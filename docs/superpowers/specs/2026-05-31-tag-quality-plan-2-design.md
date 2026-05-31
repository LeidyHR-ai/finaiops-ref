# Diseño Plan 2 — Métricas Calidad/Cobertura + UI principal

**Autor:** Juan Pérez (juan.perez@ti724.com)
**Fecha:** 2026-05-31
**Estado:** Aprobado (brainstorm sesión `plan2tags`)
**Plan anterior:** [Plan 1 Foundation](../plans/2026-05-30-tag-quality-plan-1-foundation.md) — LIVE en prod desde 2026-05-31
**Spec maestro:** [Tag Quality redesign](2026-05-30-tag-quality-design.md)
**Brief de entrada:** [Plan 2 brief](../plans/2026-05-31-tag-quality-plan-2-brief.md)

---

## Resumen

Plan 2 activa las dos métricas centrales del rediseño Tag Quality — **Calidad** y **Cobertura** — y rediseña las dos pestañas más visibles del feature: **Resumen** y **Cobertura**. Todo el cómputo es SQL determinístico contra `silver_focus_cost` + tablas gold + contrato firmado en Postgres (Plan 1). Sin Claude — eso es Plan 3 (semántico) y Plan 7 (conversacional).

Out of scope: silencios (Plan 4), alertas Novedades (Plan 5), Historia (Plan 6), retiro de las 5 sub-páginas legacy (Plan 8), drilldown expandible por sub.

---

## Filosofía heredada del spec maestro

- **Calidad ≠ Cantidad.** Dos métricas independientes. Sin score compuesto. Cada una tiene su denominador propio.
- **Cost-weighted siempre.** Todo en dólares, no en cantidad de recursos.
- **Honestidad de datos como UI feature.** Banner ámbar cuando una key requerida tiene 0 values utilizables. Calidad `—` cuando denominador es 0.
- **Densidad sin ruido** (DESIGN.md). Tablas densas sobre hero-metric bento. Píldoras independientes sin background brand.
- **Multi-tenant ready.** Servicio recibe `tenantId` y `getActiveContract` ya es per-tenant.

---

## Decisiones de diseño cerradas

| #   | Tema                                   | Decisión                                                                                                                                          |
| --- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Layout de las píldoras del Resumen     | Laterales (lado a lado, una fila). Misma jerarquía visual entre las dos.                                                                          |
| 2   | Contenido de Quick wins                | Top 5 categorías de servicio (`ServiceCategory` FOCUS) sin tag canónico, orden $ desc.                                                            |
| 3   | Matriz del contrato                    | Tabla densa con barras hairline horizontales por % + columna `$ Mes`. Mono en cifras.                                                             |
| 4   | Routing sub-vistas de Cobertura        | Query param `?view=by-tag\|matrix\|compliance` via nuqs `shallow:false`. Single page con tabs.                                                    |
| 5   | Dropdown "Por tag específico"          | Top 20 tag_keys detectadas en silver últimos 90d. Las del contrato firmado primero con badge `CANÓNICA`, separator, luego las "otras detectadas". |
| 6   | Sub breakdown                          | Filtro chip arriba `Subscription ▾` con nuqs `?sub=`. Default "Todas". Aplica a las 3 sub-vistas.                                                 |
| 7   | Overview vs Resumen                    | REWRITE in-place `/tag-quality/overview/page.tsx`. No crear ruta paralela. Plan 8 retira las viejas.                                              |
| 8   | Key requerida con 0 values utilizables | Defensivo: tratar como `is_open_set=true` (cualquier value no vacío cuenta) + emitir `warning: 'no-values'` y banner ámbar en UI.                 |

---

## Definiciones precisas (recap del spec maestro)

### Calidad

```
Calidad = Σ($ con value canónico de key requerida) / Σ($ con key requerida presente y value no vacío)
```

- Si el denominador es 0 → `null` en el servicio, `—` en la UI con tooltip "Sin datos para calcular (0% de cobertura)". Nunca 0% ni 100% en ese caso.
- "Value canónico" = matchea `tag_contract_values.value_name` para esa key, **o** la key tiene `is_open_set=true`, **o** la key tiene 0 values utilizables (defensivo — decisión 8).

### Cobertura

```
Cobertura = Σ($ con TODAS las keys requeridas presentes y value no vacío) / Σ($ total del tenant)
```

- Estricto: si falta UNA key requerida, el recurso no entra como cubierto.
- Value vacío `""` se trata como sin tag (igual que untagged).
- Por sub: cada sub usa su contrato base (heredado o aflojado con `tag_contract_sub_overrides`).
- Tenant: promedio ponderado por costo de las subs.

### Score crudo

Plan 2 expone solo **score crudo**. La función del servicio retorna el shape preparado para `{ crudo, conSilenciados }` cuando llegue Plan 4, sin refactor mayor.

---

## Arquitectura del cómputo

### Servicio principal

`apps/web/src/server/services/tag-quality-metrics.ts` (NEW)

```ts
export async function getTagQualityMetrics(tenantId: string): Promise<TagQualityMetrics>;

export type TagQualityMetrics = {
  calidad: number | null; // null si denominador = 0
  cobertura: number; // 0..1
  bySub: Array<{
    subId: string;
    subName: string;
    calidad: number | null;
    cobertura: number;
    costMonth: number;
  }>;
  byKey: Array<{
    key: string;
    isRequired: boolean;
    hasValues: boolean; // false → defensivo decisión 8
    calidad: number | null;
    cobertura: number;
    costMonth: number;
  }>;
  warnings: Array<{
    key: string;
    reason: 'no-values'; // espacio para más reasons en planes futuros
  }>;
};
```

Carga `getActiveContract(tenantId)` (Plan 1), arma la SQL parametrizada, ejecuta contra Fabric pool, agrega bySub→tenant con promedio ponderado por costo.

### Query Fabric

`apps/web/src/lib/fabric/queries/tag-coverage.ts` (NEW)

Una sola query CTE contra `silver_focus_cost`. Estructura conceptual:

```sql
WITH requeridas AS (
  -- inyectado por código: VALUES('Application_Service'), ('Environment'), ('CostCenter') ...
),
canonical_values AS (
  -- inyectado por código: ('Environment','prod'), ('Environment','dev'), ...
),
sub_loose AS (
  -- inyectado por código: keys aflojadas por sub (tag_contract_sub_overrides)
),
recursos AS (
  SELECT
    s.ResourceId,
    s.SubAccountId,
    s.ServiceCategory,
    s.BilledCost,
    -- explosión de Tags_json a key/value normalizado
    -- value vacío "" se trata como NULL
    ...
  FROM silver_focus_cost s
  WHERE s.ChargePeriodStart >= <start_of_month>
)
SELECT
  SubAccountId,
  key,
  SUM(CASE WHEN key_presente_no_vacia THEN BilledCost ELSE 0 END) AS cost_calidad_denom,
  SUM(CASE WHEN value_canonico THEN BilledCost ELSE 0 END) AS cost_calidad_num,
  SUM(CASE WHEN todas_requeridas_presentes THEN BilledCost ELSE 0 END) AS cost_cobertura_num,
  SUM(BilledCost) AS cost_total
FROM recursos
GROUP BY SubAccountId, key;
```

Detalles a resolver en implementación:

- Cómo normalizar `Tags_json` (LATERAL VIEW EXPLODE en Spark SQL si es lakehouse; varía según motor Fabric).
- Mes vigente vs últimos 30d rolling — usar mes vigente (consistente con resto de UI).
- Inyección segura de keys/values — usar parámetros, no concatenación de strings (anti-SQL-injection aunque tenant-internal).

### Query auxiliar para quick wins

`apps/web/src/lib/fabric/queries/tag-quick-wins.ts` (NEW)

Top 5 `ServiceCategory` con más `$ Mes` que NO cumplen TODAS las keys requeridas del contrato. Columnas: `ServiceCategory`, `costMonth`, `pctSinKeyPrincipal` (% de ese costo que no tiene la key requerida con peor cobertura agregada).

---

## UI — Pestaña Resumen

**Ruta:** REWRITE in-place de `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`.

### Layout

```
┌─ /tag-quality/overview ─────────────────────────────────────┐
│  Resumen                                                    │
│  Tag policy y costos sin etiquetar al detalle               │
│                                                             │
│  ┌──── Calidad ────┐  ┌──── Cobertura ────┐                 │
│  │     90%         │  │       72%         │                 │
│  │ de costo con    │  │ de costo con keys │                 │
│  │ tag canónica    │  │ requeridas        │                 │
│  └─────────────────┘  └───────────────────┘                 │
│                                                             │
│  ⚠ La key 'Owner' no tiene values declarados — reabrí       │
│    el contrato para definirlos. [Reabrir contrato]          │
│    (banner condicional al warning)                          │
│                                                             │
│  Quick wins — categorías sin tag canónico                   │
│  ┌────────────────────────────────────────────────────┐     │
│  │ Categoría          │  $ Mes    │  % sin Application │     │
│  │ Virtual Machines   │  $4,820   │  42%               │     │
│  │ Storage            │  $2,180   │  58%               │     │
│  │ App Service        │  $1,650   │  31%               │     │
│  │ SQL Database       │  $1,240   │  12%               │     │
│  │ Cosmos DB          │  $  980   │  19%               │     │
│  └────────────────────────────────────────────────────┘     │
│                                                             │
│  → Ver todo en Cobertura                                    │
└─────────────────────────────────────────────────────────────┘
```

### Componentes

**Píldoras** — `apps/web/src/components/tag-quality/quality-coverage-pills.tsx` (NEW, reusable)

- Grid 2 columnas con gap 16 px.
- Cada píldora: card con `ring-1 ring-foreground/10`, `rounded-xl`, padding 16 px. Sin background brand de relleno.
- Estructura interna:
  - Label uppercase 12 px muted-foreground (`Calidad` / `Cobertura`).
  - Valor: headline 24 px Montserrat semibold con `tabular-nums`, color `foreground`. Sufijo `%` 16 px muted-foreground.
  - Subtítulo body 13 px muted (`de costo con tag canónica` / `de costo con keys requeridas`).
- Estado `null` (Calidad): muestra `—` + tooltip "Sin datos para calcular (0% de cobertura)".
- Soporta `size: 'lg' | 'md'` por si después se reusa más chico en sidebar (Plan futuro).

**Banner ámbar** — render condicional cuando `metrics.warnings.length > 0`. Copy: "La key '<key>' no tiene values declarados — reabrí el contrato para definirlos." con CTA `[Reabrir contrato]` que linkea a `/tag-quality/contract/edit`. Usa color semántico `warning` / ámbar, mismo lenguaje que el wizard de contrato.

**Quick wins** — tabla densa, NO card grid.

- Columnas: Categoría (left), $ Mes (right, mono tabular-nums), % sin <key principal> (right, mono).
- 5 filas máximo. Si hay menos categorías con problemas, mostrar las que haya.
- Click en fila → drill al Explorer filtrado por `ServiceCategory + sin <key principal>`.
- "Key principal" = la key requerida del contrato con peor cobertura agregada (% más bajo). Si dudoso, simplificar a "% sin TODAS las requeridas" en la implementación.

**Link al final:** `→ Ver todo en Cobertura` con `text-primary underline-offset-4` (estilo link estándar de DESIGN.md), apunta a `/tag-quality/coverage`.

---

## UI — Pestaña Cobertura

**Ruta:** REWRITE `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`. Server component que lee `searchParams.view` y `searchParams.sub`.

### Header común a las 3 sub-vistas

```
Cobertura                          [Subscription: Todas ▾]
[ Por tag ] [ Matriz del contrato ] [ Compliance ]
  active     requires contract        requires keys+values
```

**Tab control:** componente client `coverage-tabs.tsx` que renderiza los 3 botones y escribe `?view=...` con nuqs `shallow:false` (memoria `[[feedback_nuqs_shallow_false]]` — sin shallow:false el server no re-renderiza).

**Tabs deshabilitadas:**

- `Matriz` deshabilitada si no hay contrato firmado con al menos 1 key marcada `is_required`. Tooltip: "Firmá el contrato para ver esta vista."
- `Compliance` deshabilitada si no hay contrato firmado **con values declarados** en al menos una key. Tooltip: "El contrato necesita values declarados para esta vista."
- Click en tab deshabilitada → link a `/tag-quality/contract/edit`.

**Filtro chip `Subscription`:** dropdown con la lista de subs del tenant + opción "Todas" (default). Escribe `?sub=<subAccountId>` con nuqs. Cuando hay sub activa, las métricas se recalculan con el contrato base + `tag_contract_sub_overrides` de esa sub. Cuando es "Todas", se agrega bySub→tenant con promedio ponderado.

### Sub-vista A — Por tag específico (siempre disponible)

`apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`

Inputs URL: `?view=by-tag&key=<tagKey>&sub=<subAccountId>`.

```
Key:  [ Application_Service ▾ ]
─────
Cobertura  82%   $12,420 / $15,150
Calidad    94%   (sobre los $12,420 con value no vacío)

Desglose por value detectado
┌─────────────────────────────────────────────────┐
│ Value              │ $ Mes    │ Estado          │
│ FinAiOps           │ $5,200   │ ✓ canónico      │
│ finaiops           │ $1,840   │ ✗ variante      │
│ (sin tag)          │ $2,730   │ ✗ untagged      │
│ ...                                              │
└─────────────────────────────────────────────────┘
```

**Dropdown de keys** — `coverage-key-dropdown.tsx` (NEW, client).

- Reutiliza endpoint `GET /api/tag-contract/detected-tags` de Plan 1.5.
- Estructura del dropdown:
  - Grupo "Canónicas del contrato" (si hay) con badge `CANÓNICA` (estilo `bg-accent text-primary` consistente con DESIGN.md).
  - Separator hairline.
  - Grupo "Otras detectadas" (resto top 20 ordenadas por $ desc).
- Default selection: primera canónica si hay contrato; sino, primera detectada.

**Desglose por value:** tabla simple. Estado = `canónico` (✓), `variante` (✗ + tooltip "no está en tu catálogo"), `untagged` (✗ + value vacío o sin tag).

### Sub-vista B — Matriz del contrato (requiere contrato firmado)

`apps/web/src/app/(dashboard)/tag-quality/coverage/_components/matrix-view.tsx`

Tabla con barras hairline + columna `$ Mes` (decisión 3). Diseño confirmado en brainstorm:

| Key                         | Cobertura | Calidad        | $ Mes   |
| --------------------------- | --------- | -------------- | ------- |
| `Application_Service` `REQ` | bar 82%   | bar 94%        | $12,420 |
| `Environment` `REQ`         | bar 71%   | bar 88%        | $11,180 |
| `CostCenter` `REQ`          | bar 68%   | bar 96%        | $10,610 |
| `Owner`                     | bar 54%   | _no requerida_ | $8,540  |

**Detalles visuales:**

- Header `text-xs uppercase tracking-wide muted-foreground`.
- Filas: `border-b border-foreground/10`, padding 12 px vertical.
- Badge `REQ` (`bg-amber-50 text-amber-900` en light, ajustado para dark según `oklch` tonal — verificar contra "Regla del Sin-Neón").
- Barras: `bg: foreground/10` (track), fill `bg-primary` (Teal Asesor) para cobertura, `bg-secondary` (Cyan Activo tinte claro) para calidad. Alto 6 px, `rounded-full`, max-width 110 px.
- Cifras `font-mono tabular-nums` a la derecha de cada barra.
- Click en fila → bookmark al `?view=by-tag&key=<X>` (drill al detalle de esa key).
- Sortable por columna (Cobertura/Calidad/$ Mes). Default: orden = orden declarado en el contrato.

**Edge case:** si una key requerida tiene 0 values utilizables, su Calidad usa el defensivo (decisión 8) y se renderiza con un icono ⚠ inline + tooltip "Tratada como values libres por contrato sin values declarados — reabrí el contrato."

### Sub-vista C — Compliance (requiere keys + values)

`apps/web/src/app/(dashboard)/tag-quality/coverage/_components/compliance-view.tsx`

Tabla cruzada por `ServiceCategory`:

| Categoría        | ✓ Ambos | Solo Cobertura | Solo Calidad | ✗ Ninguno |
| ---------------- | ------- | -------------- | ------------ | --------- |
| Virtual Machines | $3,210  | $920           | $0           | $620      |
| Storage          | $1,420  | $340           | $0           | $420      |

**Buckets:**

- ✓ Ambos: cumple cobertura (todas las requeridas presentes) Y calidad (todos los values canónicos).
- Solo Cobertura: tagged pero algún value no canónico.
- Solo Calidad: caso raro — values canónicos en las keys presentes, pero alguna otra requerida falta.
- ✗ Ninguno: ni cubierto ni calidad.

Sortable por columna. Mono tabular-nums. Sin barras (la matriz B ya tiene barras — diferenciamos por densidad numérica).

---

## Estado de la app y datos

### Lectura

- Fabric: `silver_focus_cost` + `monthly_spend_by_tag` + `dim_sub_account` (workspace `ws-finaiops-prod`, memoria `[[project_fabric_workspace]]`).
- Postgres: `tag_contracts`, `tag_contract_keys`, `tag_contract_values`, `tag_contract_sub_overrides` (Plan 1).

### Escritura

Plan 2 es **read-only**. No agrega tablas ni mutaciones nuevas. Por lo tanto **no toca el bookkeeping de Drizzle desincronizado** (memoria `[[feedback_drizzle_kit_migrate_silent_fail]]`). La deuda queda documentada para Plan 3 que probablemente sí agregue tabla.

### Caching / performance

- Query Fabric con CTE única por request — sin caché en Plan 2. Si performance es problema (>3s en `/overview`), considerar `unstable_cache` de Next con TTL 5 min y key por `tenantId`.
- Sub filter cambia query params → server re-fetch (esperado con `nuqs shallow:false`). Aceptable porque la query es agregada y rápida.

---

## Testing

### TDD obligatorio

`apps/web/tests/unit/tag-quality-metrics.test.ts` (NEW). Casos:

1. Contrato sin keys requeridas → Cobertura = 1, Calidad = `null` (denominador 0).
2. 1 key requerida sin values utilizables → Calidad usa defensivo `is_open_set=true`, warning emitido.
3. 1 key requerida con values cerrados → Calidad cuenta solo values del catálogo.
4. Sub que afloja una key → esa sub omite esa key de Cobertura y Calidad.
5. Denominador 0 en una sub específica (sub sin recursos con esa key) → Calidad bySub = `null`, no propaga NaN al tenant.
6. Promedio ponderado bySub→tenant: 2 subs con costos 80/20 y calidades 90/50 → tenant = 82.
7. Value vacío `""` → no entra a denominador de Calidad ni a numerador de Cobertura.
8. Múltiples warnings (2 keys sin values) → array de warnings con ambas.

Mocks: usar fixtures fijos para query Fabric. No conectarse a Fabric real en unit.

`apps/web/tests/unit/tag-coverage-query.test.ts` (NEW). Verifica:

- Query generada incluye filtro por `ChargePeriodStart >= <start_of_month>`.
- Filtro por sub se inyecta correctamente cuando hay `?sub=`.
- Keys del contrato se inyectan como parámetros, no string concat.

### E2E / integración

OPTIONAL: `apps/web/tests/integration/tag-quality-flow.test.ts` con conexión Fabric real al workspace prod, tenant TI724. Si CI no lo permite (no hay DB Fabric de test hoy), queda como script tsx local que se corre antes de PR.

### Validación manual pre-push

Memoria `[[feedback_ui_rollback_workflow]]`:

1. `USE_FAKE_DATA=true pnpm --filter web dev` localmente.
2. Abrir `/tag-quality/overview` y `/tag-quality/coverage` con `?view=by-tag`, `?view=matrix`, `?view=compliance`, `?sub=<X>`.
3. Verificar dark mode y light mode (memoria DESIGN.md "Light y dark como peers").
4. `pnpm --filter web build` antes de push (memoria `[[feedback_next16_build_check]]`).
5. Declarar rollback path: `git revert <commit>` o Container App revision anterior antes de empujar a main.

---

## Audit findings y deuda heredada

| Finding                            | Resolución en Plan 2                                                    |
| ---------------------------------- | ----------------------------------------------------------------------- |
| Drizzle bookkeeping desincronizado | Plan 2 es read-only — no toca. Documentar en STATE.md. Plan 3 lo asume. |
| Contrato TI724 v1 con `Owner` roto | Resuelto por decisión 8 (defensivo + banner ámbar).                     |
| 5 sub-páginas viejas siguen vivas  | No retirar — Plan 8.                                                    |
| Pre-existing CI fixes (Plan 1)     | Ya merged en main. No acción.                                           |
| `instrumentation.ts` warning       | Pre-existente — ignorar.                                                |
| MFA Azure CLI                      | Plan 2 es 100% código sin operaciones Azure — no aplica.                |

---

## Out of scope explícito

- Detección semántica con Claude — Plan 3.
- Silencios y score con silenciados — Plan 4.
- Alertas en pestaña Novedades — Plan 5.
- Historia — Plan 6.
- Claude conversacional al firmar contrato — Plan 7.
- Retiro de las 5 sub-páginas viejas (`consistency`, `alignment`, `trends`, `plan-ai`) — Plan 8.
- Píldoras en sidebar global — Plan futuro con caching (riesgo de re-cómputo por navegación).
- Drilldown expandible por sub dentro de fila — TBD futuro, sub filter chip es suficiente.
- Pestaña Trends — TBD del spec maestro, no en Plan 2.
- Notificaciones / emails — no hay infra hoy.
- Remediación / scripts Azure CLI — producto separado `tag-curator` vía MCP.

---

## Próximo paso

Cuando este spec esté aprobado, invocar `superpowers:writing-plans` para producir el plan TDD detallado (12-14 tareas en orden de implementación), y ejecutar subagent-driven en worktree aislado.

---

## Memorias relevantes

- `project_tag_quality_plan1_live_state` — estado vivo post-deploy Plan 1+1.5.
- `feedback_tag_quality_canonical_stability` — anclar canonical post-firma.
- `feedback_nuqs_shallow_false` — pasar `{ shallow: false }` para re-render server.
- `feedback_nuqs_shared_keys` — no compartir URL keys con parsers distintos.
- `feedback_next16_build_check` — `pnpm --filter web build` antes de push.
- `feedback_ui_rollback_workflow` — fake-data local + build + rollback path declarado.
- `feedback_drizzle_kit_migrate_silent_fail` — Plan 2 no aplica migrations.
- `project_fabric_workspace` — `ws-finaiops-prod` post-cutover.
- `project_focus_version` — `silver_focus_cost` 104 cols FOCUS 1.0r2 + Azure.
- `user_finops_thesis_unit_cost` — cost-weighted siempre.
- `feedback_user_communication_style` — tie everything to what user sees.
