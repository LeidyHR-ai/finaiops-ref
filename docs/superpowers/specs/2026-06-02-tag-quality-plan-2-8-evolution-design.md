# Plan 2.8 — Evolución temporal de Cobertura (diseño)

**Fecha:** 2026-06-02
**Plan anterior:** [Plan 2.7.3 — Copy corporativo](../plans/2026-06-02-tag-quality-plan-2-7-3-copy-corporate-brief.md) (mergeado a main como `19d8aab`)
**Spec maestro:** [2026-05-30-tag-quality-design.md](2026-05-30-tag-quality-design.md)
**Brief:** [2026-06-02-tag-quality-plan-2-8-evolution-brief.md](../plans/2026-06-02-tag-quality-plan-2-8-evolution-brief.md)
**Tipo:** Feature nuevo, read-only sobre gold tables existentes. Sin DB nueva, sin Anthropic, sin schema migration.

---

## Resumen

`/tag-quality/coverage` gana una sub-tab **Evolución** que grafica Cobertura del contrato (y de keys individuales) a lo largo del tiempo. El cliente filtra por granularidad (día / semana / mes / año), rango (1m / 3m / 6m / 12m / todo), key (agregado del contrato o key específica) y modo de visualización (agregado del tenant o multi-línea por sub).

**Motivación de negocio.** Hoy `/tag-quality/coverage` muestra **un solo número** — la foto actual. El cliente preguntó "cómo evoluciona la etiqueta en el tiempo". Sin tendencia visible, no hay forma de detectar regresiones (cuando una sub que tagueaba bien deja de hacerlo) ni de validar el efecto de remediaciones (después de un sweep manual, ¿la línea sube?).

**Restricción de alcance.** Solo Cobertura. Calidad (dispersión ortográfica) se difiere a Plan 2.9, pero el componente UI reserva el slot para una segunda línea (renderizado preparado para múltiples series desde día 1).

---

## Decisiones cerradas en brainstorm (2026-06-02)

| Decisión                    | Resolución                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------- | ----------------- |
| **Ubicación**               | Sub-tab dentro de `/tag-quality/coverage`. Toggle `[Explorador] [Evolución]` arriba del pill grande. URL: `?view=evolution` (nuqs).                           |
| **Default rango**           | **6 meses** (cubre el histórico relevante de TI724 sin huecos largos al inicio).                                                                              |
| **Default granularidad**    | **Mes**. Compatible con `monthly_spend_by_tag` full history. Vista FinOps natural (cierre mensual).                                                           |
| **KPIs comparativos**       | Ambos: "vs período anterior" + "vs inicio del rango". Pares de puntos porcentuales (`+2 pp` / `-3 pp`).                                                       |
| **Multi-línea por sub**     | Sí en Plan 2.8. Toggle explícito `[Agregado] [Por sub]`. En "Agregado" respeta filtro global `?sub=`. En "Por sub" ignora filtro y muestra una línea por sub. |
| **KPIs en modo Por sub**    | Tabla compacta debajo del gráfico: `Sub                                                                                                                       | Actual | vs período ant | vs inicio rango`. |
| **Slot para línea Calidad** | El componente acepta `series: SeriesPoint[][]` desde día 1. Plan 2.9 agrega segunda serie sin tocar layout.                                                   |

---

## Modelo conceptual

### Qué se mide en cada punto

Por cada período `t` (un mes / semana / día / año) y por cada subset de keys requeridas del contrato:

```
cost_with_value(t, k) = SUM(billed_cost | tag_key = k AND tag_value <> '')
cost_total(t, k)      = SUM(billed_cost | tag_key = k OR tag_key = '_untagged_')
cobertura_key(t, k)   = cost_with_value(t, k) / cost_total(t, k)
cobertura_contrato(t) = promedio_simple(cobertura_key(t, k) | k.required && k.has_usable_values)
```

Igual fórmula que Plan 2.6 (promedio simple sobre keys requeridas con values declarados), aplicada por período.

### Qué se grafica

- **Modo Agregado, key = "Cobertura del contrato"** → una línea con `cobertura_contrato(t)` por período.
- **Modo Agregado, key = key específica** → una línea con `cobertura_key(t, k)` por período.
- **Modo Por sub, key = "Cobertura del contrato"** → una línea por sub, cada una con su propio `cobertura_contrato(t)` filtrado a esa sub (incluyendo sub-overrides).
- **Modo Por sub, key = key específica** → una línea por sub con `cobertura_key(t, k)` filtrado a esa sub.

### Fuente de datos por granularidad

| Granularidad | Tabla gold                                                               | Cobertura temporal real |
| ------------ | ------------------------------------------------------------------------ | ----------------------- |
| Mes          | `monthly_spend_by_tag` (col `billing_month`)                             | Full history            |
| Año          | `monthly_spend_by_tag` agrupada por `YEAR(billing_month)`                | Full history            |
| Semana       | `daily_spend_by_tag` (col `charge_period_start`) agrupada por week-start | Últimos 35 días         |
| Día          | `daily_spend_by_tag`                                                     | Últimos 35 días         |

**Restricción dura:** si granularidad ∈ {día, semana} y rango pedido > 35 días, se ajusta automáticamente a 35 días con mensaje informativo "Granularidad daily limitada a 35 días" arriba del gráfico.

---

## UI

### Layout

```
/tag-quality/coverage?view=evolution

┌────────────────────────────────────────────────────────────┐
│  [Explorador]  [Evolución✓]                               │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Granularidad: [día] [semana] [mes✓] [año]                │
│  Rango:        [1m] [3m] [6m✓] [12m] [todo]               │
│  Key:          [Cobertura del contrato (agregado) ▾]      │
│  Vista:        [Agregado✓]  [Por sub]                     │
│                                                            │
│  ┌──────────────────────────────────────────────────────┐ │
│  │ 100% ┤                                                │ │
│  │      │                                                │ │
│  │  50% ┤   ○────○────○────○────○────○                  │ │
│  │      │                                                │ │
│  │   0% ┤                                                │ │
│  │      └─dic──ene──feb──mar──abr──may─────────────────  │ │
│  └──────────────────────────────────────────────────────┘ │
│                                                            │
│  Modo Agregado:                                            │
│    Cobertura actual:    87%                                │
│    vs mes anterior:     +2 pp                              │
│    vs inicio del rango: +12 pp                             │
│                                                            │
│  Modo Por sub (cuando aplica):                             │
│    Sub                  Actual  vs ant   vs inicio         │
│    TI724-PRODUCCION     91%     +1 pp    +8 pp             │
│    TI724-AI-PRODUCCION  84%     +3 pp    +15 pp            │
│    FinOps               99%     0        +1 pp             │
│    …                                                       │
└────────────────────────────────────────────────────────────┘
```

### Comportamiento de los controles

| Control                                     | Default                                                                                  | Notas                                                                                                                                       |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Toggle Explorador/Evolución                 | `Explorador`                                                                             | nuqs `?view`. Default sin param = Explorador. `view=evolution` activa esta vista.                                                           |
| Granularidad                                | `Mes`                                                                                    | nuqs `?gran=month\|week\|day\|year`. Cambio re-fetcha.                                                                                      |
| Rango                                       | `6m`                                                                                     | nuqs `?range=1m\|3m\|6m\|12m\|all`. Cambio re-fetcha.                                                                                       |
| Key                                         | `Cobertura del contrato (agregado)` cuando hay contrato; key con más costo cuando no hay | Reusa `CoverageKeyDropdown` del Plan 2.6 — mismo comportamiento que el Explorador (opción "agregado" como primer ítem cuando hay contrato). |
| Vista                                       | `Agregado`                                                                               | nuqs `?mode=agg\|per-sub`. Default agg.                                                                                                     |
| Filtro sub global (heredado de `/coverage`) | Sin filtro                                                                               | En modo Agregado se respeta. En modo Por sub se ignora (con tooltip "Filtro de sub no aplica en vista Por sub").                            |

### Manejo de estados

| Estado                                                                    | Render                                                                                                                                                                                         |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sin contrato**                                                          | Banner "Firme el contrato para medir la evolución del contrato. Mientras tanto, está viendo la evolución de la key con más costo: `{key}`." + gráfico con esa key.                             |
| **Contrato sin keys requeridas con values usables** (caso TI724 v1 Owner) | Pill cobertura del período = `null`. Gráfico con gaps. Banner ámbar "Cobertura del contrato es null porque la única key requerida no tiene values declarados — reabra el contrato y firme v2." |
| **Período sin denominador** (sub no tuvo gasto en ese período)            | Gap (no se renderiza el punto).                                                                                                                                                                |
| **Rango daily > 35d**                                                     | Auto-clamp a 35d. Mensaje informativo arriba del gráfico.                                                                                                                                      |
| **Loading**                                                               | Skeleton del gráfico + controles deshabilitados.                                                                                                                                               |
| **Error**                                                                 | Banner rojo con mensaje y botón "Reintentar".                                                                                                                                                  |

---

## Arquitectura técnica

### Capas

```
┌──────────────────────────────────────────────────────────┐
│  /tag-quality/coverage/page.tsx (SERVER COMPONENT)       │
│  - Lee searchParams (view, gran, range, key, mode, sub)  │
│  - Si view=evolution: llama service + renderiza Evolution│
│  - Si no: renderiza explorador actual (sin cambios)      │
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│  server/services/tag-quality-evolution.ts                │
│  - getCoverageEvolution(params): EvolutionResult         │
│  - Orquesta: query Fabric → pivot → cómputo TS           │
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│  lib/fabric/queries/tag-coverage-evolution.ts            │
│  - getMonthlyTagSpend(params): rows                      │
│  - getDailyTagSpend(params): rows                        │
│  - T-SQL safe (assertTagKeySafe en keys interpoladas)    │
└──────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────┐
│  components/coverage/_components/evolution-view.tsx      │
│  (CLIENT COMPONENT)                                      │
│  - Controles (granularidad, rango, key, vista)           │
│  - Recharts LineChart                                    │
│  - Tabla KPI por sub                                     │
└──────────────────────────────────────────────────────────┘
```

### Archivos nuevos

| Archivo                                                                                  | Propósito                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/src/lib/tag-quality/period-buckets.ts`                                         | Helpers puros: `bucketsForRange({granularity, range, today, tenantTz})` devuelve `{start, end, periods: Date[]}`. Maneja TZ Bogotá. Convierte daily → weekly por week-start (lunes).                   |
| `apps/web/src/lib/fabric/queries/tag-coverage-evolution.ts`                              | Query builders T-SQL para `monthly_spend_by_tag` y `daily_spend_by_tag`. Filtros: keys requeridas, rango fechas, sub opcional. Devuelve rows `{periodStart, subId, tagKey, costWithValue, costTotal}`. |
| `apps/web/src/server/services/tag-quality-evolution.ts`                                  | `getCoverageEvolution(params)`. Orquesta query + pivot + cómputo TS. Maneja modo agregado vs por sub. Calcula KPIs comparativos. Maneja gaps.                                                          |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx`       | Componente cliente. Controles + Recharts `LineChart` con `lines` dinámicas. Tabla KPI por sub.                                                                                                         |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/coverage-view-toggle.tsx` | Toggle `[Explorador] [Evolución]` con nuqs `?view`.                                                                                                                                                    |

### Archivos modificados

| Archivo                                                      | Cambio                                                                                                           |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` | Lee `?view=`. Si `evolution`, llama `getCoverageEvolution` y renderiza `<EvolutionView>`. Si no, sigue como hoy. |

### Tipos

```ts
type Granularity = 'day' | 'week' | 'month' | 'year';
type Range = '1m' | '3m' | '6m' | '12m' | 'all';
type Mode = 'agg' | 'per-sub';

interface EvolutionParams {
  granularity: Granularity;
  range: Range;
  selectedKey: string | null; // null = agregado del contrato
  mode: Mode;
  sub?: string; // solo se respeta en mode='agg'
  contractRequiredKeys: string[]; // keys requeridas con values usables
  hasContract: boolean;
}

interface SeriesPoint {
  periodStart: Date;
  periodLabel: string; // "may 2026" / "sem 18" / "2026-05-12" / "2026"
  cobertura: number | null;
  costTotal: number;
}

interface SubKpi {
  subId: string;
  current: number | null;
  vsPrevious: number | null;
  vsRangeStart: number | null;
}

interface EvolutionResult {
  series: { subId?: string; subName?: string; points: SeriesPoint[] }[]; // 1 elem en modo agg, N en modo per-sub
  kpisAgg?: { current: number | null; vsPrevious: number | null; vsRangeStart: number | null }; // solo en modo agg
  kpisPerSub?: SubKpi[]; // solo en modo per-sub
  clampedRange?: { requested: Range; effective: Range }; // si auto-clamp pasó
  warnings: string[]; // textos UI ("Granularidad daily limitada a 35 días", etc.)
}
```

---

## Cómputo SQL (referencia)

### Granularidad mes (también base para año)

```sql
SELECT
  billing_month AS period_start,
  sub_account_id AS sub_id,
  tag_key,
  SUM(CASE WHEN tag_value IS NOT NULL AND tag_value <> '' THEN billed_cost ELSE 0 END) AS cost_with_value,
  SUM(billed_cost) AS cost_total
FROM monthly_spend_by_tag
WHERE billing_month >= @start
  AND billing_month <= @end
  AND tag_key IN (<contract required keys>, '_untagged_')
  -- AND sub_account_id = @sub  (solo cuando mode='agg' && sub presente)
GROUP BY billing_month, sub_account_id, tag_key
ORDER BY billing_month, sub_account_id
```

Después en TS: pivot por `(periodStart, subId)` + cómputo del promedio simple sobre keys requeridas.

### Granularidad día / semana

```sql
SELECT
  charge_period_start AS period_start,
  sub_account_id AS sub_id,
  tag_key,
  SUM(CASE WHEN tag_value IS NOT NULL AND tag_value <> '' THEN billed_cost ELSE 0 END) AS cost_with_value,
  SUM(billed_cost) AS cost_total
FROM daily_spend_by_tag
WHERE charge_period_start >= @start
  AND charge_period_start <= @end
  AND tag_key IN (<contract required keys>, '_untagged_')
  -- AND sub_account_id = @sub  (cuando aplica)
GROUP BY charge_period_start, sub_account_id, tag_key
ORDER BY charge_period_start, sub_account_id
```

Para semanal: agrupar en TS por `weekStart(periodStart, tenantTz)` post-query.

### Granularidad año

Query igual al de mes pero agrupando en TS por `YEAR(periodStart)` después de devolver filas mensuales.

### Trampas conocidas

1. **Bucket `_untagged_`**: filtrar por `tag_key = '_untagged_'`, NO por `tag_value`. Memoria `project_ti724_tag_policy`.
2. **T-SQL boolean literals**: nunca `TRUE/FALSE` en CASE WHEN. Usar `1=1` / `1=0`. Memoria `feedback_tsql_boolean_literals`.
3. **Interpolación de keys**: `assertTagKeySafe(key)` antes de meter en SQL. Si una key requerida del contrato no pasa el check, el cómputo del período aborta con error claro.
4. **TZ tenant Bogotá**: `billing_month` y `charge_period_start` son fechas — el cálculo de período/semana debe usar `firstOfMonth()`, `weekStart()` del producto, no `getUTCMonth()`. Memoria implícita del bug de Plan 2.7.

---

## Cómputo TS (pivot + promedio simple)

```ts
function computeCoveragePerPeriod(
  rows: TagSpendRow[],
  contractRequiredKeys: string[],
  mode: 'agg' | 'per-sub',
): SeriesPoint[][] {
  // 1. Group rows por (periodStart, subId, tagKey).
  //    En modo 'agg', subId se ignora (todos los rows van al bucket tenant).
  // 2. Por cada (periodStart [, subId]):
  //    a. cost_total_period = SUM(cost_total | tagKey in requiredKeys ∪ '_untagged_')
  //    b. Por cada k in requiredKeys:
  //       cobertura_key = cost_with_value(k) / cost_total_period
  //    c. cobertura_periodo = promedio_simple(cobertura_key | k.has_usable_values)
  //    d. Si cost_total_period = 0 → cobertura_periodo = null (gap)
  // 3. Devolver series ordenadas por periodStart.
}

function computeKpisAgg(series: SeriesPoint[]): KpisAgg {
  // current = última cobertura no-null
  // vsPrevious = current - cobertura del período anterior
  // vsRangeStart = current - cobertura del primer período del rango
  // Si current o referencia son null → KPI = null.
}
```

---

## Edge cases

| Caso                                                                          | Comportamiento                                                                                               |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Contrato firmado pero sin keys requeridas con values usables (TI724 v1 Owner) | Todos los `cobertura_periodo` = `null`. Línea con gaps. Banner explicativo.                                  |
| Período sin gasto en una sub                                                  | Esa sub no aparece en ese punto (gap en su línea).                                                           |
| Sub con cobertura = `null` todos los períodos del rango                       | Línea se omite del gráfico. KPI por sub muestra "—".                                                         |
| Filtro sub global activo + modo Por sub                                       | Filtro sub se ignora con tooltip explicativo. Para volver a una sola línea, cambiar a modo Agregado.         |
| Rango "todo" + granularidad día                                               | Auto-clamp a últimos 35d. Warning visible.                                                                   |
| Rango 12m + granularidad mes pero hay menos de 12m de historia                | Solo se grafican los meses con data. Sin huecos visuales al inicio.                                          |
| Key seleccionada no existe en algún período                                   | `cost_with_value = 0` y `cost_total` solo del bucket `_untagged_`. Cobertura = 0% o `null` si denominador 0. |
| Cliente cambia granularidad mientras carga                                    | Cancelar request anterior (Suspense + key del componente con params como key).                               |

---

## Out of scope explícito (Plan 2.8)

| Out of scope                                                                                      | Por qué                                                                                                              | Cuándo                                           |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **Línea de Calidad**                                                                              | El cómputo de Calidad-key (dispersión ortográfica) viene en Plan 2.9.                                                | Plan 2.9. El slot UI ya está reservado.          |
| **Job nightly `tag_quality_runs`**                                                                | Plan 2.8 lee gold tables existentes. La tabla de snapshots nightly es scope de Plan 6 (Historia auditable completa). | Plan 6.                                          |
| **Eventos de cambio sobre el gráfico** (marcas verticales en el día de firma, sub-override, etc.) | El timeline de eventos vive en la pestaña Historia (TBD Plan 4+).                                                    | Pestaña Historia.                                |
| **Forecast / proyección**                                                                         | Solo histórico real, sin extrapolación.                                                                              | Plan futuro, no priorizado.                      |
| **Comparación inter-tenant**                                                                      | Single-tenant hoy.                                                                                                   | Multi-tenant Fase 1+.                            |
| **Export del gráfico a PNG/CSV**                                                                  | Foco en visualización in-app.                                                                                        | Plan futuro si el cliente lo pide.               |
| **Vista compliance ∩ coverage temporal**                                                          | Compliance no existe como métrica todavía.                                                                           | Después de Plan 2.9 + decisión sobre compliance. |

---

## Tests obligatorios (TDD)

| Test file                                                   | Cobertura                                                                                                                                                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/tests/unit/period-buckets.test.ts`                | `bucketsForRange` para cada combinación granularidad × rango. Edge cases: mes con tenant TZ Bogotá vs UTC, semana arranque lunes, rango "todo" con auto-clamp en daily.                                       |
| `apps/web/tests/unit/tag-coverage-evolution-query.test.ts`  | Query builders T-SQL safe. Snapshot del SQL generado para mes / semana / día / año, con y sin filtro sub. Bucket `_untagged_` siempre incluido en `tag_key IN (…)`. `assertTagKeySafe` invocado por cada key. |
| `apps/web/tests/unit/tag-quality-evolution-service.test.ts` | Pivot. Promedio simple sobre requeridas. Modo agg + modo per-sub. KPIs comparativos correctos (vs anterior, vs inicio rango). Gaps cuando denominador 0 o keys sin values usables. Auto-clamp de rango.       |
| `apps/web/tests/unit/evolution-view.test.tsx`               | Render del toggle, render del gráfico con N series, render de la tabla KPI por sub, fallback "—" cuando KPI es null, banner ámbar contrato sin values, warning de auto-clamp.                                 |

---

## Smoke test post-deploy

1. Abrir `https://finance.ti724.com/tag-quality/coverage` (sigue funcionando como Explorador, sin cambios).
2. Click toggle **Evolución**. URL pasa a `?view=evolution`.
3. Default: gráfico mensual, últimos 6 meses, key = "Cobertura del contrato (agregado)", modo Agregado.
4. Como el contrato TI724 v1 tiene Owner sin values usables, la línea aparece con gaps + banner ámbar explicativo. KPIs comparativos muestran "—".
5. Cambiar key a una key específica del dropdown (por ejemplo `Application_Service`) → línea recalculada con cobertura real.
6. Cambiar granularidad a **Semana** → línea con puntos por semana de las últimas 4-5 semanas.
7. Cambiar a **Día** → línea con ~35 puntos diarios.
8. Cambiar rango a **Todo** con granularidad día → auto-clamp a 35d con warning visible.
9. Activar **Por sub** → multi-línea con una serie por sub (7 subs TI724). Tabla KPI por sub debajo.
10. Filtrar sub global = `TI724-PRODUCCION` en modo Por sub → filtro ignorado con tooltip. Volver a Agregado → filtro respetado, una sola línea.
11. Verificar que el Explorador no se rompió: toggle de vuelta a Explorador, drill-down por key funciona como antes.

---

## Memorias relacionadas

Memorias críticas que esta sesión debe respetar:

- `project_tag_quality_live_state` — estado vivo del feature, incluyendo bug TI724 v1 Owner.
- `project_ti724_tag_policy` — tag canónico `Application_Service`, bucket `_untagged_` filtrado por `tag_key`.
- `feedback_tsql_boolean_literals` — no usar `TRUE/FALSE` en T-SQL.
- `feedback_worktree_baseref_local_commits_lost` — push a main antes de EnterWorktree.
- `feedback_user_communication_style` — copy en español neutro impersonal, atado a lo que se ve en pantalla.
- `project_finaiops_commercial` — brief-grade, sin voseo (el test `copy-no-voseo.test.ts` del Plan 2.7.3 también escanea los nuevos archivos UI).
- `feedback_next16_build_check` — correr `pnpm --filter web build` antes de pushear (server / client boundary).

---

## Próximo paso

Cuando este spec esté aprobado, se invoca `superpowers:writing-plans` para producir el plan TDD `docs/superpowers/plans/2026-06-02-tag-quality-plan-2-8.md` (~8-10 tareas). Después, push origin main, EnterWorktree y ejecución subagent-driven.
