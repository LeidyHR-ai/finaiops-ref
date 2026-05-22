# Prompt — Camino B Explorer (sesión paralela)

Self-contained. Pegar literal en una sesión nueva de Claude Code (cualquier dir, ideal `~/FinAiOps`). El bloque entre triple backticks es el prompt completo.

**Contexto del prompt (para vos, antes de pegarlo):** este prompt arranca cold a otro Claude a resolver el "camino B" del Explorer — combinar tag dimensions con dims no-tag (ServiceName, RegionId, ResourceType, etc.). La opción iii (Tags MapType queryable desde T-SQL) ya fue descartada empíricamente (ver `docs/sessions/2026-05-17-tags-maptype-exploration.md`). El nuevo agente evalúa entre opciones (i) JOIN naïve con disclaimer y (ii) pipeline change con `Tags_json`.

---

```
Camino B — Explorer: soportar queries que combinen tag dimensions con dimensiones no-tag

## Contexto del proyecto

FinAiOps (~/FinAiOps, github.com/juanpper1984/finaiops) es producto FinOps comercial single-tenant TI724 que va a la venta. Es producto live en `finaiops-web` (Azure Container Apps eastus2). Lee FOCUS data desde Microsoft Fabric (`ws-finaiops-prod / lh_focus_data`). Push a `main` = deploy automático en ~4 min.

Léete `docs/STATE.md` antes de hacer nada — es la fuente de verdad del proyecto. Memoria persistente en `~/.claude/projects/-Users-juanperez-FinAiOps/memory/MEMORY.md` (especialmente `project_finaiops_commercial.md`, `project_ti724_tag_policy.md`, `user_finops_thesis_unit_cost.md`).

Usuario: Juan (juan.perez@ti724.com). NO programador — usa español plano sin jargon. Brief-grade en docs.

## El problema concreto que estás resolviendo

En Explorer (`apps/web/src/app/(dashboard)/explorer/page.tsx`), el usuario combina filtros y groupBy sobre dimensiones FOCUS. Tags ahora se exponen como dos dimensiones first-class (`tag_key`, `tag_value`) — commit `777016a`.

**Hoy (último commit Explorer, camino A + mini-b):** si el usuario mezcla tags con dimensiones no-tag (ServiceName, RegionId, ResourceType, etc.), `explorer.ts:assertTagCompatibleColumns` tira un error claro en español. Mientras tanto no se puede ejecutar la query. Excepción: SubAccountName ya funciona via mini-camino-b (LEFT JOIN selectivo con silver para resolver el nombre).

**Camino B (tu trabajo):** habilitar combinaciones válidas tipo:
- groupBy `tag_value` (filter tag_key='Application_Service') + filter `ServiceName='Microsoft.Compute'` → "cuánto cuesta cada app sólo en compute"
- groupBy `ServiceName` + filter `tag_key='Application_Service'`, `tag_value='AI-Testing'` → "qué servicios consume AI-Testing"
- groupBy `RegionId` + filter `tag_key='Application_Service'`, `tag_value IN ('AI-Testing','GOSEM')` → "qué regiones consumen estas 2 apps"

## El obstáculo arquitectural — tag-row explosion

Las tablas de tags actuales están **agregadas** a un grano distinto:

- `monthly_spend_by_tag`: una fila por `(billing_month, sub_account_id, billing_currency, tag_key, tag_value)`. NO tiene service_name ni region_id.
- `daily_spend_by_tag`: igual pero con `charge_period_start` (35-day rolling).
- `silver_focus_cost`: row-level FOCUS (104 cols, charge-level). `Tags` es MapType, **NO queryable como col escalar — ver `docs/sessions/2026-05-17-tags-maptype-exploration.md`** (descartado empíricamente 2026-05-17, 11 vectores probados, todos fallan con "Invalid column name 'Tags'"). SQL endpoint de Fabric no expone cols MapType.

El obstáculo: JOIN naïve entre silver (o `daily_spend_fact`/`monthly_spend_fact`) con las tag tables sobre `(período, sub_account_id, billing_currency)` **multiplica filas**. Si una subscription tiene 5 tag_values bajo Application_Service y 3 bajo Project en un mes, JOIN con silver atacha **8 filas tag a cada charge** de esa sub. Filtrar `tag_key='Application_Service'` reduce a 5 filas tag → todavía hay multi-counting de costos.

**La aggregation que hicieron las tag tables pierde la atribución charge→tag.** Esa atribución sólo existe en bronze (Tags MapType de FOCUS) y NO es accesible desde T-SQL.

## Aproximaciones posibles (evaluá vos cuál es correcta)

**(i) JOIN naïve con disclaimer + filtro tag_key obligatorio**
- Acepta el multi-counting cuando hay múltiples tag_values en el mismo tag_key. Documenta el comportamiento ("los totales no necesariamente suman al gran total").
- Pro: 100% en frontend, sin cambios de pipeline.
- Contra: matemáticamente incorrecto. Para producto comercial brief-grade es riesgoso.

**(ii) Pipeline change: gold table con atribución charge-level**
- Pedirle al pipeline `~/FOCUS/` que produzca `daily_spend_by_tag_explicit` con grano `(charge_period_start, sub_account_id, service_name, service_category, region_id, tag_key, tag_value)` — explota las tags a nivel charge antes de agregar. O alternativa más simple: agregar col `Tags_json NVARCHAR(MAX)` a silver_focus_cost (1 línea Spark), expone Tags queryable con JSON_VALUE / OPENJSON.
- Pro: matemáticamente correcto, JOIN simple (o ni siquiera necesita JOIN si es la col Tags_json).
- Contra: pipeline change real (~1-2 días si es tabla nueva, ~1 hora si es col nueva), coordinar con sesión de `~/FOCUS/`.

**(iii) Silver query con Tags MapType expandido** — **DESCARTADA**
- Ya probada empíricamente 2026-05-17. SQL endpoint Fabric no expone cols MapType. Ver `docs/sessions/2026-05-17-tags-maptype-exploration.md`.

**Recomendación de Claude que escribió este prompt**: probablemente (ii) col `Tags_json` es la solución correcta long-term para producto comercial. Es matemáticamente correcta, simple de implementar (1 línea Spark en notebook silver), y desbloquea cualquier query inline futura sin más JOINs. Pero requiere coordinación con sesión `~/FOCUS/`.

Si querés evitar pipeline change, (i) con disclaimer prominente puede ser MVP aceptable mientras se evalúa volumen real del problema de multi-counting.

## Archivos involucrados

- `apps/web/src/server/services/explorer.ts` — donde está `assertTagCompatibleColumns`, `buildTagSql`, `runExplorerQuery`. Cuando camino B esté completo, retirá `assertTagCompatibleColumns`.
- `apps/web/src/lib/explorer/focus-columns.ts` — tag_key y tag_value declarados. No tocar a menos que necesités campos nuevos en FocusColumn type.
- `apps/web/src/lib/explorer/types.ts` — tipo `GoldTable` ya incluye daily_spend_by_tag. Posiblemente agregues un tipo "joined" o nueva tabla si camino (ii).
- `apps/web/tests/unit/explorer-query.test.ts` — actualizá los tests que verifican el comportamiento de assertTagCompatibleColumns. Agregá tests positivos para los casos mixed que ahora funcionan.
- `apps/web/src/lib/sql-guard/index.ts` — si tu solución usa nuevas tablas o JOINs con tablas no whitelisted, agregá a `FABRIC_WHITELIST`.
- `apps/web/src/app/api/explorer/dimensions/[column]/route.ts` — sólo si la UX de filtro cambia (ej: si forzás tag_key cuando hay mezcla).
- `apps/web/src/components/explorer/add-filter-popover.tsx` — sólo si la UX cambia.
- `docs/STATE.md` — actualizá el P3 de "Explorer: camino B" para reflejar la solución elegida y removelo de "deuda detectada" cuando termines.

## Reglas del proyecto

1. **NUNCA toques el endpoint o queries del Explorer sin entender el grano de las tablas**. Las 14 x_* cols expuestas son first-class (`x_ResourceGroupName` es la más crítica). No las elimines ni las renombres.
2. **`pnpm --filter web build` y `pnpm --filter web test` deben pasar antes de cualquier commit**. La rule de memory `feedback_next16_build_check` lo exige.
3. **Sanity check obligatorio vs prod TI724** antes de commit final. Patrón: `apps/web/scripts/sanity-check-explorer-tag-mix.ts` o `sanity-check-explorer-tag-subname.ts`. Reusá pool de Fabric vía `from '../src/lib/fabric/pool'`.
4. **Memoria del proyecto** (`project_finaiops_commercial`): producto comercial, brief-grade docs/specs/errors. Mensajes de error en español, sin jargon SQL, sin "Invalid column name".
5. **Commit message en español, conventional commits**. Co-Authored-By para Claude.
6. **NO push automático**. Cuando tengas todo verde local, pedile a Juan que confirme push. El push triggerea deploy en ~4 min (sin staging — push a main = producción).
7. **Tag canónico TI724 = `'Application_Service'`** (NO `'Application'` que es default de fake-data). Verificado empíricamente, en memoria `project_ti724_tag_policy`.

## Deliverables esperados al final

1. **Decisión arquitectural documentada**: cuál de (i) o (ii) elegiste y por qué (en commit message + STATE.md).
2. **Código implementado**: SQL builders, validación, mapeos, sin regresión de los casos que ya funcionaban.
3. **Tests**: 92+ pass. Cobertura para los nuevos paths positivos (mixed que ahora funcionan) Y negativos (lo que sigue sin soportarse si algo queda fuera de scope).
4. **Sanity check end-to-end vs prod**: nuevo script o extensión de los existentes cubriendo al menos 3 casos: tag-only (ya funciona), mezcla que ahora funciona (nuevo), mezcla que sigue rota si algo queda fuera de scope (clear error).
5. **STATE.md actualizado**: deuda P3 "camino B" pasa a "resolved 2026-MM-DD" o removida; cualquier nueva limitación que descubras va a P3.
6. **Commit local** (no push). Listo para Juan revise y push.

## Lo que NO se toca

- Resto del Explorer (queries que no involucran tags) — sigue funcionando como hoy.
- Las 14 cols `x_*` expuestas — first-class del producto.
- El pipeline `~/FOCUS/` — si tu solución requiere cambios allá, NO los hagas vos; documentá la propuesta en STATE.md y se la pasamos a una sesión en `~/FOCUS/`.
- La biblioteca `agents/library/` — deliverable separado.

## Empezá

1. `cd ~/FinAiOps && git log --oneline -10` para ver commits recientes (debería verse el recap doc, mini-b, camino A, etc.)
2. Leé `docs/STATE.md`
3. Leé `docs/sessions/2026-05-17-explorer-session-recap.md` para mapa del Explorer
4. Leé `docs/sessions/2026-05-17-tags-maptype-exploration.md` para confirmar que (iii) está descartado
5. Leé `apps/web/src/server/services/explorer.ts` completo para entender camino A + mini-b vigentes
6. Recién ahí decidí entre (i) y (ii), y empezá a codear

Cuando termines, devolveme un resumen: qué approach elegiste, qué cambió, qué validaste, qué quedó pendiente, paths exactos de archivos modificados.
```
