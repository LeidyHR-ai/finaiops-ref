# Sesión 2026-05-18 — Camino B Explorer + Migración a Page-level filter bar

Recap durable. Para estado general del producto, leer `docs/STATE.md`. Para memorias persistentes, leer `~/.claude/projects/-Users-juanperez-FinAiOps/memory/MEMORY.md`.

---

## 1. Hitos shipped

### A. Camino B Explorer (combinar tags con dims no-tag)

Habilitado por pipeline change `Tags_json NVARCHAR(MAX)` en `silver_focus_cost` (sesión paralela `~/FOCUS/`, commit `9608a96`, 140k filas validadas).

FinAiOps commit **`d335453`**:

- `runExplorerQuery` re-ruteado:
  - **Caso puro tag** (todas las cols del query están en `TAG_TABLE_COL`): `buildTagSql` contra `monthly_spend_by_tag` o `daily_spend_by_tag` (camino A, intacto).
  - **Caso tag + non-tag con `tag_key` específico**: `buildSilverSqlWithJson` contra silver con `JSON_VALUE(Tags_json, '$.<tag_key>')` para filtros y groupBy de tags.
  - **Caso tag + non-tag sin `tag_key` específico**: error útil con guidance ("agregá filtro Tag — Dimensión con UN solo valor").
- `assertTagCompatibleColumns` eliminado (reemplazado por routing condicional).
- `safeJsonPath` regex `/^[A-Za-z0-9_-]+$/` sobre tag_key — SQL injection guard.

Validación vs prod TI724 (5/5 casos pasan, `apps/web/scripts/sanity-check-explorer-camino-b.ts`):

- AI-Testing en 4 Resource Groups (120 filas)
- Application_Service total en 28 RGs (783 filas)
- 8 apps en Virtual Machines (211 filas)
- Regresión camino A OK (daily_spend_by_tag, 470 filas)
- Mensaje de error útil cuando falta tag_key específico

### B. Migración del filtro global → page-level filter bar

Modelo anterior: topbar con `GlobalFiltersBar` (subs + date popover) común a todas las páginas dashboard.
Modelo nuevo: cada página tiene su propio `PageControlBar` con date inline + subs + slot para palancas locales.

**Fase 1** — pilot en /explorer (`714a59f`):

- `<PageControlBar>` (`apps/web/src/components/layout/page-control-bar.tsx`): contenedor genérico con date inline + subs + `children` slot.
- `<DateRangeInline>` (`apps/web/src/components/filters/date-range-inline.tsx`): dropdown de 6 presets + 2 date pickers libres. "Personalizado" no es seleccionable; aparece como label disabled cuando los dates no matchean preset.
- `<ExplorerControls>` (rename del antiguo ControlBar): solo palancas Explorer-específicas (granularidad / métrica / agrupar por / export). Sección "Rango" eliminada — la cubre PageControlBar.
- `FocusColumn.nonFilterableInPopover?: boolean` — flag nuevo. `SubAccountName` marcado true (groupBy disponible, filter popover lo esconde porque scope subs vive arriba). `SubAccountId` sin tocar.
- `GlobalFiltersBarConditional` (wrapper client temporal) escondía el topbar filter en /explorer.

**Fase 2** — aplicación a las otras páginas (`234d63b`):

- `Overview`: solo date + subs (sin palancas locales).
- `Spending`: + `<SpendingControls>` (Vista: Application_Service / Environment).
- `Trends`: + `<TrendsControls>` (Granularidad + Stack).
- `Anomalies`: + `<AnomaliesControls>` (Severidad).
- `Tag Quality`: + `<TagQualityControls>` (Tag clave) en `overview` / `coverage` / `consistency` / `alignment`.
- `Tag Quality / plan-ai` y `Tag Quality / trends` son placeholder (no leen filtros) — no migradas.

**Fase 3** — cleanup (`605a689`):

- Eliminados: `GlobalFiltersBar`, `GlobalFiltersBarConditional`, `DateRangeFilter` (popover).
- Topbar simplificado: logo izquierda, ThemeToggle + email + Salir a la derecha (`ml-auto`).
- `SubAccountFilter` sobrevive (lo consume `PageControlBar`).

### C. Bug fixes detectados en el camino

| Commit    | Fix                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `66d384c` | Subs filter no aplicaba en Explorer — `parseExplorerQuery` no leía `?subs=...`; ahora se inyecta como filter implícito sobre `SubAccountId`. Y "Personalizado" hecho disabled (no seleccionable). |
| `e68c7f6` | Default server-side = "Mes actual"; `detectPreset(null,null)` → `current_month` para coherencia cliente/server al cargar sin URL params.                                                          |
| `7bf9519` | Defaults nuevos Explorer: granularidad = `month`, groupBy = `SubAccountName` (antes vacío sin breakdown = chart vacío).                                                                           |
| `53acc2d` | Stack "Subscription" en `/trends` usaba el ID; ahora usa SubAccountName via LEFT JOIN selectivo con silver (mismo patrón que mini-camino-b del Explorer).                                         |
| `1e80c86` | Stack "Region" en `/trends` con granularidad mensual hacía fallback a `service_category` (copy-paste bug); ahora rutea a silver con `DATETRUNC(month, ChargePeriodStart)`.                        |
| `ba706bc` | `currency-filter.tsx` huérfano borrado (post-retiro del currency picker del topbar).                                                                                                              |

### D. Auditoría columnas del groupBy Explorer (sesión previa)

`focus-columns.ts` ahora separa 46 columnas filtrables en:

- **24 principales** del groupBy: identidad + servicio/región + recurso (resourceType) + cargo + precio/unidad + factura/proveedor + compromisos + tags + extensiones Azure clave.
- **22 advanced**: marcadas `isAdvanced: true`. Aparecen bajo "── Avanzado (advanced users only) ──" en el dropdown.

Filter popover sigue mostrando las 46. Auditoría completa en commit `8705156`.

---

## 2. Estructura final UI por página

| Página                     | Topbar           | PageControlBar (scope) | PageControlBar (palancas locales)             |
| -------------------------- | ---------------- | ---------------------- | --------------------------------------------- |
| `/overview`                | Logo + user menu | Período + Subs         | —                                             |
| `/spending`                | idem             | Período + Subs         | Vista (tag clave)                             |
| `/trends`                  | idem             | Período + Subs         | Granularidad + Stack                          |
| `/anomalies`               | idem             | Período + Subs         | Severidad                                     |
| `/tag-quality/overview`    | idem             | Período + Subs         | Tag clave                                     |
| `/tag-quality/coverage`    | idem             | Período + Subs         | Tag clave                                     |
| `/tag-quality/consistency` | idem             | Período + Subs         | Tag clave                                     |
| `/tag-quality/alignment`   | idem             | Período + Subs         | Tag clave                                     |
| `/tag-quality/plan-ai`     | idem             | (placeholder)          | —                                             |
| `/tag-quality/trends`      | idem             | (placeholder)          | —                                             |
| `/explorer`                | idem             | Período + Subs         | Granularidad + Métrica + Agrupar por + Export |

`SubAccountName` ya no aparece en el filter popover del Explorer (cubierto por scope arriba). `SubAccountId` sigue disponible como filter avanzado.

---

## 3. Cleanup deps + huérfanos

- `@tremor/react`, `date-fns` eliminados de `apps/web/package.json` (sin imports en `src/`).
- 3 archivos huérfanos eliminados en Fase 3 (`global-filters-bar.tsx`, `global-filters-bar-conditional.tsx`, `date-range-filter.tsx`).
- `currency-filter.tsx` eliminado antes (commit `ba706bc`).

---

## 4. Pendientes priorizados

Ver `docs/STATE.md` §"Deuda detectada". Highlights:

- **Cleanup completo currency state** — UI ya removida, backend `cur` sigue. Decisión separada.
- **Tag clave dropdown dinámico** — Spending y Tag Quality hardcoded a 2 opciones; poblar desde data.
- **Páginas Tag Quality placeholder** — `/tag-quality/plan-ai` y `/tag-quality/trends` esperan Phase 8 (chat) y job nightly de tag_quality_runs.
- **Detector huérfanos SKU semanal** — SQL listo, falta wirelo.
- **Sweep amplio post-fix tag conventions** — grep adicional para encontrar cualquier residuo.
- **Polish Explorer** — dedup `fmtCurrency`, skeleton loading en consultas rápidas, parse fechas UTC explícito.

---

## 5. Para próxima sesión — cómo arrancar

1. Leer `docs/STATE.md` (~5 min)
2. Leer este recap si la próxima sesión toca PageControlBar o palancas locales
3. Antes de cualquier commit: `pnpm --filter web build` + `pnpm --filter web test`
4. Antes de push de cambios SQL: sanity script vs prod TI724 (patrón en `apps/web/scripts/sanity-check-*.ts`)
5. STATE.md update en el mismo commit que el código (regla del propio STATE.md)

---

## 6. Commits clave (cronología)

```
605a689 chore(layout): Fase 3 — cleanup GlobalFiltersBar del topbar
1e80c86 fix(trends): stack 'region' en mensual usa silver
53acc2d fix(trends): stack 'Subscription' usa SubAccountName
234d63b feat(layout): Fase 2 — PageControlBar en Overview/Spending/Trends/Anomalies/Tag Quality
7bf9519 feat(explorer): defaults nuevos — granularidad=mes, groupBy=SubAccountName
e68c7f6 fix(date-filter): retirar Personalizado del dropdown + default = Mes actual
66d384c fix(explorer): subs filter aplica + Personalizado no seleccionable
714a59f feat(layout): Fase 1 — PageControlBar pilot en /explorer
ba706bc chore: borrar currency-filter.tsx huérfano
d335453 feat(explorer): camino B — tag + non-tag via JSON_VALUE(Tags_json)
52f1c15 docs(camino-b): decisión + prompt para sesión ~/FOCUS/
```
