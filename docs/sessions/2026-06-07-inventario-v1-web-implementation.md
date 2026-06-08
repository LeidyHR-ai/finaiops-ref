# Inventario V1 — implementación web (sesión 2026-06-07)

**Estado:** Branch `feat/inventario-v1-web` lista para review, validación 100% verde, **NO mergeada a main**.
**Spec:** [`docs/superpowers/specs/2026-06-07-inventario-design.md`](../superpowers/specs/2026-06-07-inventario-design.md) (en branch `docs/inventario-spec-2026-06-07`).
**Backup pre-cambio:** `~/Backups/finaiops/2026-06-07-094221-pre-inventario-v1.sql.gz` (125KB, pg_dump v18 vs server v16.13, 20 tablas).

---

## Qué es y por qué

Nuevo menú `/inventario` que entrega el inventario completo de recursos Azure de las 7 subscriptions con foco en fecha de creación, tiempo de vida, TCO histórico y señales accionables. FOCUS es spec de billing y no trae `creationTime` ni estado en vivo de recursos, por lo que la fuente principal es **Azure Resource Graph** sincronizada cada 2h a una tabla nueva `azure_inventory` (Postgres), JOINed en runtime con `silver_focus_cost` para los datos de costo.

V1 cierra dos de los cuatro jobs de uso planteados en el brainstorming (auditoría operativa + caza de obsoletos) y deja la fundación de datos lista para V2 (drilldown de dependencias) y V3 (TCO proyectado + unit economics por recurso) sin reescritura.

## Decisiones del brainstorming (consolidadas en spec)

| Tema                    | Decisión                                                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fuente principal        | Azure Resource Graph KQL (gratis, query masiva única)                                                                                               |
| Sync                    | Container Apps Job, cron `0 */2 * * *`, Managed Identity con `Reader` sobre Management Group TI724                                                  |
| Costo en runtime        | LEFT JOIN ad-hoc con `silver_focus_cost` desde el server component                                                                                  |
| Tabla Postgres          | `azure_inventory` con tenant_id default 'TI724', soft-delete via `still_exists`                                                                     |
| Sidebar entry           | **Sin icono** (decisión explícita del usuario) — placeholder invisible para alineación                                                              |
| Columnas tabla          | 15 columnas con scroll horizontal: Nombre, Tipo, Categoría, SKU, Subscription, RG, Región, Estado, Creado, Edad, $ MTD, $ Mes ant., $ TCO, App, Env |
| Filter chips            | 5: sin tags, apagado pagando, +1 año, nuevos este mes, top 10 caros                                                                                 |
| Drill-down              | Side panel derecho ~50% viewport, navegación ↑/↓ con flechas, ESC cierra                                                                            |
| Drill-down contenido V1 | Tags object, properties JSON, link Azure Portal, link a Tag Quality. **Gráfico costo diario placeholder** (pendiente data del sync)                 |

## Implementación

17 archivos, 3501 líneas insertadas. Commit `b3bfefe`:

**Capa de datos:**

- `apps/web/src/lib/postgres/schema/inventory.ts` — Drizzle schema `azure_inventory` (19 columnas, 5 índices)
- `apps/web/src/lib/postgres/schema/index.ts` — barrel export
- `apps/web/drizzle/0008_regular_the_executioner.sql` — migración generada (**NO aplicada a prod**)
- `apps/web/src/lib/inventory/types.ts` — `InventoryRow`, `InventoryChipId`, `InventoryFilters`, `FreshnessLevel`
- `apps/web/src/lib/inventory/azure-types.ts` — `getFriendlyType()` con 27 mapeos Azure
- `apps/web/src/lib/inventory/filters.ts` — 5 predicados de chips + `applyFilters()` + `getFreshnessLevel()`
- `apps/web/src/lib/inventory/queries.ts` — `getInventoryRows()` con JOIN ad-hoc, `getInventoryLastSync()`, `getInventoryStats()`
- `apps/web/src/lib/inventory/resource-graph.ts` — KQL query + endpoint para el Job futuro

**UI:**

- `apps/web/src/app/(dashboard)/inventario/page.tsx` — server component
- `apps/web/src/app/(dashboard)/inventario/inventory-table.tsx` — client component (tabla + filtros + paginación + drill-down state + keyboard nav + CSV export)
- `apps/web/src/app/(dashboard)/inventario/inventory-drill-down.tsx` — side panel
- `apps/web/src/app/(dashboard)/inventario/freshness-badge.tsx` — badge última sync
- `apps/web/src/app/(dashboard)/inventario/filter-chips.tsx` — los 5 chips
- `apps/web/src/components/layout/sidebar.tsx` — entry "Inventario" SIN icono (icon opcional en tipo, placeholder invisible para alineación)

**Tests:**

- `apps/web/tests/unit/inventory-filters.test.ts` — 18 casos para predicados (`isUntagged`, `isStoppedPaying`, `isOverOneYear`, `isNewThisMonth`, `getTopCostIds`, `applyFilters`, `getFreshnessLevel`)

## Validación

- ✅ typecheck `pnpm -r typecheck` — 0 errors
- ✅ lint `pnpm -r lint` — 0 errors (1 warning: React Compiler skip por uso de librería incompatible, no bloqueante)
- ✅ tests `pnpm -r test` — 391/391 passed (incluye los 18 nuevos)
- ✅ build `pnpm --filter web build` — Next 16.2.4 compila con `/inventario` en la lista de rutas

## Parqueado para review humano

| Item                           | Estado                            | Acción                                                                                                                                      |
| ------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Migración 0008**             | SQL generado, NO aplicado a prod  | Aplicar manual con workflow tsx + firewall ([feedback_prod_postgres_firewall_workflow](#)). Backup ya está en `~/Backups/finaiops/`.        |
| **Container Apps Job sync 2h** | Diseño en spec, código NO escrito | PR separado en sesión propia: `apps/inventory-sync/` + Bicep `infra/inventory-sync-job.bicep` + role assignment MI + primera corrida manual |
| **Merge a main**               | Branch lista                      | Crear PR → revisar diff → fast-forward o squash → push main → Container App revision auto en ~5 min                                         |

## Sin Container Apps Job, qué pasa al mergear

La página `/inventario` cargará tabla vacía hasta que el Job exista. El empty state es honesto:

> "Sin inventario sincronizado todavía. El sync corre cada 2 horas."

No bloquea el merge — la UI funciona y el `getInventoryRows()` retorna `[]` limpiamente cuando la tabla `azure_inventory` está vacía.

## Lecciones técnicas (Next 16 + React Compiler)

Tres patrones que el React Compiler de Next 16.2.4 enforza estrictamente y que requieren rewrites del código que el agente del Workflow generó por defecto:

1. **`Date.now()` durante render → "Cannot call impure function during render"**. Solución: `useState(() => Date.now())` (lazy init que corre una vez al mount) + `setInterval` que llama a `setState` con valor nuevo para forzar re-render con timestamp actualizado.

2. **`setState` dentro de `useEffect` → "set-state-in-effect" rule (react-hooks v6+)**. Solución: patrón "deriving state from props" de React 19 — `setState` durante render guardado por una comparación de estado previa:

   ```tsx
   const key = `${a}|${b}|${c}`;
   const [lastKey, setLastKey] = useState(key);
   if (lastKey !== key) {
     setLastKey(key);
     setPage(1);
   }
   ```

3. **`Intl.NumberFormat` definido a nivel módulo y llamado desde JSX → "impure function"**. Solución: definir el formatter como arrow function inline dentro del componente body. Mismo patrón ya validado en `apps/web/src/app/(dashboard)/overview/page.tsx` (commit `ba4b7d9`).

4. **Workflow tool validator** rechaza scripts que contengan los tokens literales `Date.now()`, `Math.random()`, `new Date()` aunque sean strings dentro de prompts de agents. Workaround: redactar los prompts en prosa, sin código JS literal con esos tokens — los agents son lo suficientemente capaces para escribir el código correcto con descripción narrativa.

## Diseño brand-aligned (DESIGN.md compliance)

- ✅ Cero emojis funcionales (palabras + colores semánticos)
- ✅ Roboto Mono solo en cifras + IDs (`font-mono tabular-nums`)
- ✅ OKLCH via tokens Tailwind (no hex hardcoded)
- ✅ Verde/Rojo Universal en estados (`text-emerald-600`/`text-red-600`)
- ✅ Hairlines `border-border` para separación, sin shadows
- ✅ Tabla densa: `text-sm` body, headers `font-medium text-xs uppercase tracking-wide`
- ✅ Strings ES para chrome, inglés para términos Azure
- ✅ Multi-tenant ready: `DEFAULT_TAG_KEY_CANONICAL` desde `lib/config/tags.ts`, `tenant_id` en tabla

## Links

- **Spec:** https://github.com/juanpper1984/finaiops/tree/docs/inventario-spec-2026-06-07/docs/superpowers/specs/2026-06-07-inventario-design.md
- **Feat branch:** https://github.com/juanpper1984/finaiops/tree/feat/inventario-v1-web
- **Crear PR:** https://github.com/juanpper1984/finaiops/pull/new/feat/inventario-v1-web
- **Backup local:** `~/Backups/finaiops/2026-06-07-094221-pre-inventario-v1.sql.gz`

---

## Bloque tarde/noche (post-deploy) — 2026-06-07 ~17:00 → 19:40 hora Colombia

Tras el deploy de la mañana, el usuario detectó 4 issues a corregir. Total
6 commits adicionales a main, todos validados (typecheck 0 / lint 0 errors /
vitest 390/390 / build Next 16 OK) antes de push.

### `6b1f6ce` feat(sidebar): icono `Boxes` para Inventario

Decisión inicial fue "sin icono" (placeholder span invisible). El usuario
reconsideró post-deploy y pidió consistencia con los otros 6 items del
sidebar. Solución: import `Boxes` de lucide-react, marcar el campo `icon`
como requerido en el tipo `NavItem`, eliminar el placeholder. Más simple
que el opcional + placeholder.

### `5e1f48d` fix(consistency): filtro Subs canónico en Tag Quality + Inventario

El usuario detectó que Tag Quality (4 sub-páginas) e Inventario habían
inventado sus propios filtros de sub:

- **Tag Quality**: `SubFilterBar` custom (native select single-value,
  label "Suscripción", URL param `sub`)
- **Inventario**: dropdown interno en `InventoryTable` (state local
  single-select)

Mientras Overview / Explorer / Trends / Anomalies usan el patrón canónico
`PageControlBar` + `SubAccountFilter` (multi-select checkbox popover,
label "Subs", URL param `subs` array).

**Refactor unificó todo al patrón canónico**:

- `SubFilterBar` **borrado** del repo (`apps/web/src/components/tag-quality/sub-filter-bar.tsx`).
- `InventoryTable` dropdown removido — el filter vive en `page.tsx`
  server-side (`allRows.filter` por `filters.subs`).
- Tag-quality layout agrega `PageControlBar` con `Suspense + Skeleton`.
- Inventario page agrega `PageControlBar`.
- Services tag-quality refactorizados:
  - `getTagQualityMetrics({subAccountId?: string})` → `({subAccountIds?: readonly string[]})`
  - `getCoverageEvolution({subAccountId})` → `({subAccountIds})`
  - `getGovernanceTotals`, `getKeyPresenceAmount` → idem
  - `buildTagCoverageQuery`, `buildSingleKeyCoverageQuery`, `buildMonthlyTagSpendQuery` → idem
- SQL: `WHERE SubAccountId = '?'` → `WHERE SubAccountId IN ('?', '?', ...)`
  con escape per ID. Vacío o ausente = sin filtro.
- 5 archivos de tests actualizados para el nuevo nombre + IN clause.

`InventoryFilters.subscription` removido del tipo — el filter es global,
no per-page local.

### `16b40d4` fix(inventario): case-mismatch en JOIN azure_inventory↔silver

Usuario reportó que `/inventario` mostraba **$0 en todos los costos** (MTD,
mes anterior, TCO). Investigación:

- Resource Graph (popula `azure_inventory`) **preserva case original**
  Azure: `/subscriptions/.../resourceGroups/RG-XYZ/providers/Microsoft.Compute/virtualMachines/sh-avd-0`
- silver_focus_cost (FOCUS export Azure CM) **lowercased**: `/subscriptions/.../resourcegroups/rg-xyz/providers/microsoft.compute/virtualmachines/sh-avd-0`

`WHERE ResourceId IN (...)` con IDs PascalCase no matcheaba nada en silver.

**Fix**: `LOWER(ResourceId)` en ambos lados en `apps/web/src/lib/inventory/queries.ts`:

```sql
WHERE LOWER(ResourceId) IN (${ids_lowercased})
GROUP BY LOWER(ResourceId)
```

Y `costMap.get(inv.resourceId.toLowerCase())` en la merge JS.

Verificado contra prod con script ad-hoc: para `vdh-cce-0` retornó
$26.35 TCO, $17.45 MTD, $8.90 prev_month. Trade-off: `LOWER()` no usa
índice. Si pasa de 2s, mover normalización al sync (`apps/inventory-sync/src/postgres.ts`)

- UPDATE masivo de filas existentes. Memoria `feedback_inventory_join_case_mismatch`.

### `e0d6a39` fix(inventario): filtro Subs no funcionaba

Usuario reportó que al activar el filter de Subs (post-fix anterior), la
tabla mostraba **0 recursos**. Investigación:

- `/api/dimensions/subs` retorna `sub_account_id` en formato **completo**:
  `/subscriptions/99583ee4-7198-4398-a886-2733adb2c918` (de
  `sub-account-map.ts`, mismo formato que `silver_focus_cost.SubAccountId`)
- `azure_inventory.subscription_id` guarda solo el **GUID**:
  `99583ee4-7198-4398-a886-2733adb2c918` (campo `subscriptionId` de
  Resource Graph, sin path)

`filters.subs.includes(r.subscriptionId)` comparaba `'/subscriptions/99583ee4-...'`
contra `'99583ee4-...'` — nunca matcheaba.

**Fix**: strip prefijo `/subscriptions/` en el server component antes del
filter:

```ts
const subGuids = filters.subs.map((s) => s.replace(/^\/subscriptions\//, ''));
const rows =
  subGuids.length === 0 ? allRows : allRows.filter((r) => subGuids.includes(r.subscriptionId));
```

Memoria `feedback_inventory_subs_filter_format`.

### Memoria nueva consolidada

3 entries creadas hoy en el atardecer:

- **`feedback_inventory_join_case_mismatch`**: patrón LOWER() en ambos lados para JOIN entre Resource Graph data y FOCUS data.
- **`feedback_inventory_subs_filter_format`**: format mismatch subscription_id GUID vs `/subscriptions/<guid>`. Normalizar en el consumer.
- **`feedback_subs_filter_canonical_pattern`**: NO inventar filtros per-page. Usar siempre `PageControlBar` + `SubAccountFilter` + `useGlobalFilters` (label "Subs", URL param `subs[]`). Services aceptan `subAccountIds?: readonly string[]`.

### Notas adicionales

- Las **3 subs sin billing export** (PoC_Adres, SUB-LANDING-EASTUS-PROD,
  TarjetaDeCredito) aparecen en `azure_inventory` pero NO en el dropdown
  Subs (porque `sub-account-map.ts` está hardcoded a las 7 con billing).
  Decisión actual: dejar así (las 3 son visibles cuando filter=todas, basta).
  Si surge necesidad, agregar al map.
- Postgres `azure_inventory.subscription_id` se quedó en formato GUID
  short. Para futuros consumers que crucen con FOCUS, normalizar en el
  consumer es la convención. Alternativa long-term: lowercase + path-full
  en el sync. Documentado en memorias.

---

## Bloque madrugada 2026-06-08 (4 commits adicionales tras documentación previa)

Cuatro iteraciones más después del cierre de la tarde-noche, todas con el
mismo loop: bug reportado por el usuario → fix → push → deploy → siguiente.

### `f8f07cc` fix(inventario): fallback a MIN(ChargePeriodStart) cuando RG no da timeCreated

**Bug**: ~265 de 541 recursos en `/inventario` mostraban "Creado" y "Edad"
vacías. Investigación reveló que Azure Resource Graph **NO expone
`properties.timeCreated` para muchos tipos**: storage accounts (40/40),
KeyVaults (15/15), Log Analytics workspaces (13/13), ServerFarms,
NICs, alerts, etc. Solo VMs/SQL/Compute lo exponen. `createdTime` top-level
tampoco existe en RG (verificado: KQL falla con `Operator_FailedToResolveEntity`).

**Fix**: cascada de 2 niveles en `getInventoryRows()`:

1. Resource Graph `properties.timeCreated` — fecha real (source `'resource-graph'`)
2. `MIN(ChargePeriodStart)` de silver — primera factura (source `'billing'`, asterisco)

Agregado `MIN(ChargePeriodStart) AS first_billed_at` al SELECT del JOIN
existente con silver — costo $0 (mismo round-trip). Nuevo campo
`InventoryRow.createdAtSource: 'resource-graph' | 'billing' | null`. UI
muestra asterisco + tooltip "Aproximada — primera factura" cuando source
es `'billing'`. PRODUCT.md principio 3 (honestidad de datos).

Memoria `feedback_inventory_created_at_fallback`.

### `c9244e8` fix(inventario): tercer nivel de fallback con `first_seen_at`

**Bug**: el fallback billing resolvió storage/KV/workspaces, pero ~150
recursos siguieron vacíos — NICs, NSGs, public IPs, alert rules, network
watchers, action groups, restore point collections, runbooks. Son tipos
que **no generan facturación propia** (sub-recursos o recursos gratuitos)
así que silver no los tiene.

**Fix**: tercer nivel en la cascada usando `azure_inventory.first_seen_at`
(timestamp del primer sync que detectó el recurso, default `now()` NOT NULL).
Final shape:

```
1. resource-graph  (timeCreated)        → 2025-04-22       (sin asterisco)
2. billing         (MIN(charge_period)) → 2025-05-01*      (tooltip "primera factura")
3. tracked-since   (first_seen_at)      → 2026-06-07*      (tooltip "primera detección del sync")
4. null            (no debería ocurrir)  → "—"
```

Para el sync inicial de hoy muchos recursos caen en `'tracked-since'`
con edad `0d` — honesto. En syncs futuros las edades convergen al valor
real para recursos genuinamente nuevos.

Workflow tool usado para orquestar: Implementation → Validation gate →
Commit. Todo verde en validation (typecheck 0, lint 0, vitest 390/390,
build Next 16 OK). Memoria extendida en `feedback_inventory_created_at_fallback`.

### `e2faa31` fix(inventario): tabla densa B — 9 columnas sin scroll horizontal

**Issue**: el usuario eligió la opción "Full 14 cols" en brainstorming AM,
pero esa misma noche dijo: "tu propuesta previa de dejar menos columnas
es mejor opción y nos evitamos el scroll horizontal". Mea culpa explícito
del usuario sobre la decisión inicial.

**Refactor**: 15 → 9 columnas. Final shape:

```
Nombre · Tipo · Sub · RG · App · Env · Edad · $ MTD · $ TCO
```

Columnas movidas a drill-down (sin pérdida de info — el panel lateral
ya tenía todo):

- Categoría → sigue como filter dropdown arriba
- SKU, Región, Estado (running/stopped), Creado (fecha raw), $ Mes anterior
  → al panel lateral derecho al click

**Tooltips heredan la info movida** sin agregar UI:

- Hover Nombre → ResourceId completo
- Hover Tipo → type FQN (`microsoft.compute/virtualmachines`)
- Hover Edad → fecha exacta + nota si es 'billing' o 'tracked-since'
- Hover $ MTD → estado + monto. Si "apagado pagando" muestra `!` rojo
  inline sin requerir hover
- Hover $ TCO → "Mes anterior: $X"

`min-w-[1100px]` → `min-w-[900px]` (cabe cómodo en 1280px+ sin scroll).

CSV export mantiene los 17 campos completos — es artefacto separado
para análisis offline.

Memoria nueva `feedback_lean_table_with_tooltips`: para tablas densas
con >10 dimensiones, default a 7-10 cols + tooltips/drill-down.
Brainstorming debe ofrecer Lean primero como default, Full como opt-in.

### Memoria nueva consolidada (madrugada)

- **`feedback_inventory_created_at_fallback`** (extendida) — cascada de 3
  niveles + lista de tipos afectados verificados en prod + alternativa
  ARM REST API descartada.
- **`feedback_lean_table_with_tooltips`** (nueva) — patrón "tabla 7-10
  cols + tooltips" para evitar scroll horizontal. Lección del refactor 15→9.

### Estado final 2026-06-08 ~01:35 hora Colombia

14 commits a main en 24h (Inventario V1 end-to-end + 7 fixes/refactors
post-deploy + 3 commits de docs). Toda la cadena del feature:

- Tabla `azure_inventory` poblada (sync corre cada 2h vía Container Apps Job)
- Página `/inventario` con 9 cols + 5 chips + 2 dropdowns + drill-down + CSV
- Filtro Subs canónico (PageControlBar, mismo patrón que el resto del producto)
- Costos poblados (case-mismatch fix LOWER ResourceId)
- Fechas pobladas en ~100% de las filas (3-tier fallback)
- Cero scroll horizontal en monitor estándar
- Honestidad de datos vía asteriscos + tooltips diferenciados
