# Sesión 2026-05-17 — Explorer tag work + biblioteca FOCUS

Recap para futuras sesiones. Para estado general del producto, leer `docs/STATE.md`. Para memorias durables, leer `~/.claude/projects/-Users-juanperez-FinAiOps/memory/MEMORY.md`.

---

## 1. Lo que se shipped y deployó esta sesión

Cronología de commits (todos en `main`, deployed):

```
043c6b4 fix(explorer): bucket untagged renders como "(untagged)" en groupBy tag
118984a docs(state): registrar resultado de exploración Tags MapType en P3 camino B
85e7abc docs(exploration): Tags MapType NO es queryable desde T-SQL en Fabric
b6a32b3 feat(explorer): SubAccountName via LEFT JOIN selectivo (mini-camino-b)
799847b fix(explorer): error claro al combinar tag dimensions con dims no-tag (camino A)
ff92ddd feat(agents/library): commit deliverable comercial sesión multi-agente FOCUS
777016a feat(explorer): tag_key + tag_value como dimensiones first-class (fix dropdown vacío)
40fd6f0 docs(state): cleanup inconsistencias residuales
5660059 docs(state): replace "1.0r2 estricto" misnomer → Azure CM dialect
56c3b9b docs(state): catch up con eje unit-cost + bug fixes 2026-05-16/17
e55f596 fix(tags): align tag conventions with TI724 prod data
```

Estado del Explorer en producción al cierre de sesión:

- ✅ Tags se exponen como dos dimensiones independientes: `tag_key` ("Tag — Dimensión") y `tag_value` ("Tag — Valor")
- ✅ Filter dropdowns populan con valores reales (`monthly_spend_by_tag` source, full history)
- ✅ Contextual scoping: dropdown de `tag_value` se acota al `tag_key` filtrado activamente
- ✅ Routing: granularity `month` → `monthly_spend_by_tag`, `day`/`week` → `daily_spend_by_tag` (35-day window)
- ✅ Mezcla tag + non-tag → error claro en español (camino A; `assertTagCompatibleColumns`)
- ✅ `SubAccountName` funciona con tags via `LEFT JOIN (SELECT id, MAX(name) FROM silver WHERE recent GROUP BY id) sa` (mini-camino-b)
- ✅ Bucket `_untagged_` se renderiza `(untagged)` en charts cuando groupBy es tag_key o tag_value (cosmético)

Banner viejo "Tags sólo Mes" eliminado (`tags-monthly-banner.tsx`).

---

## 2. Archivos clave del Explorer (mapa rápido)

```
apps/web/src/
├── lib/explorer/
│   ├── focus-columns.ts       ← FOCUS_COLUMNS catalog. Tag entries en CATEGORICAL_COLUMNS.
│   │                            FILTERABLE_DIMENSIONS = la lista que ve el filter popover.
│   ├── types.ts               ← FocusColumn type, GoldTable type, ExplorerQuery type.
│   └── use-explorer-state.ts  ← Hook nuqs-based para URL state del Explorer.
│
├── server/services/
│   ├── explorer.ts            ← runExplorerQuery + 4 SQL builders + routing.
│   │                            ↳ TAG_TABLE_COL: mapeo cols Explorer → tag tables.
│   │                            ↳ TAG_QUERY_JOIN_COLS: dims que requieren JOIN con silver.
│   │                            ↳ needsSilverJoin(q), assertTagCompatibleColumns(q).
│   │                            ↳ buildTagSql, buildSilverSql, buildDailyGoldSql,
│   │                              buildMonthlyGoldSql.
│   └── explorer-dimensions.ts ← listDimensionValues para el filter dropdown.
│                                Routing especial para tag_key/tag_value.
│
├── components/explorer/
│   ├── add-filter-popover.tsx ← UI del filter selector. Pasa state.filters via JSON
│   │                            cuando selectedCol === 'tag_value' (scoping contextual).
│   ├── control-bar.tsx        ← granularity / metric / groupBy controls.
│   ├── filter-panel.tsx       ← lista de filtros activos con chips removibles.
│   ├── pivot-table.tsx        ← tabla de resultado.
│   └── stacked-bar-chart.tsx  ← chart de resultado.
│
├── app/(dashboard)/explorer/page.tsx  ← entry point. Lee state, llama runExplorerQuery.
└── app/api/explorer/
    ├── dimensions/[column]/route.ts   ← GET endpoint para filter dropdown.
    └── export/                        ← export CSV.
```

Tests + sanity scripts del Explorer:

```
apps/web/tests/unit/
├── explorer-columns.test.ts   ← FOCUS_COLUMNS catalog assertions.
└── explorer-query.test.ts     ← runExplorerQuery routing tests.

apps/web/scripts/
├── sanity-check-explorer-tags.ts         ← popular dropdowns vs prod (vivo).
├── sanity-check-explorer-tag-mix.ts      ← validar error path + casos compatibles.
├── sanity-check-explorer-tag-subname.ts  ← validar JOIN selectivo SubAccountName.
└── explore-tags-maptype.ts               ← exploración descartando opción iii.

docs/sessions/
└── 2026-05-17-tags-maptype-exploration.md  ← resultado de la exploración (iii).
```

---

## 3. Convenciones técnicas críticas (NO romper)

| Convención                                                                | Fuente de verdad                                             |
| ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Tag canónico TI724 = `'Application_Service'` (NO `'Application'`)         | `project_ti724_tag_policy.md` en memoria                     |
| Bucket untagged: `tag_key = '_untagged_'` AND `tag_value = ''`            | mismo + STATE.md §Capa de datos                              |
| Tag tables NO tienen ServiceName/RegionId/ResourceType/etc.               | STATE.md §Tablas gold                                        |
| Silver `Tags` MapType NO queryable desde T-SQL                            | `docs/sessions/2026-05-17-tags-maptype-exploration.md`       |
| Dialecto FOCUS Azure CM (NO "1.0 estricto")                               | STATE.md §Capa de datos                                      |
| `DEFAULT_TAG_KEY_CANONICAL` configurable via env var (multi-tenant ready) | `apps/web/src/lib/config/tags.ts`                            |
| 14 cols `x_*` expuestas en Explorer son first-class del producto          | STATE.md tabla policy. `x_ResourceGroupName` la más crítica. |
| `pnpm --filter web build` + `test` obligatorios antes de commit           | memoria `feedback_next16_build_check`                        |
| Sanity check vs prod TI724 obligatorio antes de push de cambios de SQL    | patrón establecido esta sesión                               |
| Mensajes de error en español, brief-grade, sin SQL jargon                 | memoria `project_finaiops_commercial`                        |

---

## 4. Pendientes Explorer (priorizado)

### 4.1 Camino B completo (sesión propia, prompt ya armado)

**Goal:** soportar queries que combinen tag dimensions con dims no-tag arbitrarias (ServiceName, RegionId, ResourceType, etc.) — hoy bloqueadas por `assertTagCompatibleColumns`.

**Constraint:** la JOIN naïve entre silver y tag tables sufre tag-row explosion. Mitigaciones:

- Filtrar `tag_key='<específico>'` en la JOIN clause (UX hint en filter popover)
- Aceptar multi-counting con disclaimer
- Pedirle al pipeline `~/FOCUS/` la col `Tags_json NVARCHAR(MAX)` (1 línea Spark, expone tags como JSON queryable con `JSON_VALUE`)

**Prompt para sesión paralela:** ver historial de esta conversación, mensaje con encabezado "Camino B — Explorer: soportar queries que combinen tag dimensions con dimensiones no-tag". Self-contained, listo para pegar en sesión nueva.

**Cuando se cierre B completo:** retirar `assertTagCompatibleColumns` de `explorer.ts`.

### 4.2 Otras mejoras Explorer (usuario las traerá)

Juan dijo "falta mucho del Explorer". Las trae cuando volvamos. P3 polish ya identificados en STATE.md:

- Dedup `fmtCurrency` (chart vs table)
- Skeleton loading aparece incluso en consultas rápidas
- Parse fechas como UTC explícito en el server

### 4.3 NO hacer (decidido)

- **Daily window > 35 días warning** — usuario aclaró que funciona bien (devuelve hasta 35 días, comportamiento esperado). NO agregar warning ni fallback.
- **Refactor `schema.ts` runtime** — espera al upgrade FOCUS 1.2 (decisión existente en STATE.md).

---

## 5. Para próxima sesión Explorer — cómo arrancar

1. Leer `docs/STATE.md` (~5 min)
2. Leer este recap completo
3. Si la tarea es camino B → abrir sesión paralela con el prompt del historial. Mientras corre, vos y yo charlamos sobre otras mejoras
4. Si la tarea es polish P3 → directo al código, los archivos están mapeados arriba
5. Antes de cualquier commit: `pnpm --filter web build` + `test` + sanity script vs prod si el cambio toca SQL
6. STATE.md update en el mismo commit que el código (regla del propio STATE.md)

---

## 6. Productos relacionados (contexto, NO confundir)

- `~/FOCUS` — pipeline upstream que produce `silver_focus_cost` + tag tables. NO se modifica desde sesión FinAiOps. Si camino B requiere pipeline change (col `Tags_json`), se propone acá y se ejecuta en sesión paralela `~/FOCUS`.
- `~/TI724/numerario-*` — marca pausada, no operar acá.

---

## 7. Cierre

Sesión productiva: 11 commits, 4 fixes Explorer en producción, 1 biblioteca comercial committed, 1 exploración técnica documentada, STATE.md re-alineado con realidad Azure CM dialect honestamente.

Total token usage al cierre: ~620k de 1M (compactable a ~200k preservando STATE.md + memorias + este recap como referencia durable).
