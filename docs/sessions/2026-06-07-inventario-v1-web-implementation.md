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
