# Prompt — Agregar col `Tags_json` a silver_focus_cost (sesión paralela ~/FOCUS/)

Self-contained. Pegar literal en una sesión nueva de Claude Code en `~/FOCUS/`. El bloque entre triple backticks es el prompt completo.

**Contexto para vos (Juan), antes de pegarlo:** este prompt habilita el "camino B" del Explorer FinAiOps. Hoy `silver_focus_cost.Tags` es MapType y NO queryable desde T-SQL — bloqueamos combinaciones tag + non-tag (ej: filtrar Application_Service + agrupar por ResourceGroup). Después de este pipeline change, el Explorer podrá hacer `WHERE JSON_VALUE(Tags_json, '$.Application_Service') = 'AI-Testing'` y agrupar por cualquier dim. Una vez deployed, volvés a la sesión FinAiOps y completamos el código Explorer.

---

````
Agregar col `Tags_json` a silver_focus_cost — habilitar JSON_VALUE queries desde T-SQL

## Contexto del proyecto

Estás en `~/FOCUS/` (pipeline Microsoft Fabric que produce silver_focus_cost desde bronze FOCUS de Azure Cost Management). El pipeline corre en Fabric notebook Spark y deja silver_focus_cost en `ws-finaiops-prod / lh_focus_data` (workspace prod).

La tabla downstream `silver_focus_cost` la consume el producto FinAiOps (`~/FinAiOps`) — webapp FinOps comercial single-tenant TI724.

Leé `~/FOCUS/STATE.md` o equivalente antes de hacer nada — debería ser fuente de verdad del pipeline. Memoria persistente en `~/.claude/projects/-Users-juanperez-FOCUS/memory/MEMORY.md` si aplica.

Usuario: Juan (juan.perez@ti724.com). NO programador — explicame en español plano qué vas haciendo.

## El cambio concreto

Agregar UNA columna nueva a `silver_focus_cost`:

- **Nombre:** `Tags_json`
- **Tipo:** `STRING` en Spark / `NVARCHAR(MAX)` en T-SQL endpoint
- **Contenido:** la col existente `Tags` (MapType<STRING, STRING>) serializada a JSON string. Ejemplo: si `Tags = {"Application_Service": "AI-Testing", "Project": "Sentinel"}`, entonces `Tags_json = '{"Application_Service":"AI-Testing","Project":"Sentinel"}'`.

## Por qué

- FOCUS define `Tags` como MapType.
- El SQL endpoint de Fabric Lakehouse NO expone MapType columns (verificado empíricamente 2026-05-17 — ver `~/FinAiOps/docs/sessions/2026-05-17-tags-maptype-exploration.md`).
- Esto bloquea queries útiles tipo "costo de Application_Service='AI-Testing' por Resource Group" desde T-SQL.
- Una columna `STRING` con JSON string es queryable directo: `JSON_VALUE(Tags_json, '$.Application_Service')`.

## Approach técnico

En el notebook Spark que produce silver_focus_cost:

```python
from pyspark.sql.functions import to_json, col
df = df.withColumn("Tags_json", to_json(col("Tags")))
````

Eso es. Una línea. El resto de la pipeline queda igual — `Tags` MapType original se mantiene (no romper backward compat con cualquier consumer existente), `Tags_json` se agrega como col adicional.

## Validación

1. Después del rebuild, verificar que `Tags_json` existe en el schema de silver_focus_cost.
2. Validar que para una fila random, `Tags_json` es JSON parseable y matchea el contenido de `Tags`.
3. Smoke test desde T-SQL endpoint (Fabric SQL analytics endpoint o equivalente):
   ```sql
   SELECT TOP 5 SubAccountName, x_ResourceGroupName,
          JSON_VALUE(Tags_json, '$.Application_Service') AS app
   FROM silver_focus_cost
   WHERE Tags_json IS NOT NULL
     AND JSON_VALUE(Tags_json, '$.Application_Service') IS NOT NULL
   ```
   Debería devolver filas con valores reales en `app`.

## Storage / performance

- `Tags_json` agrega ~50-200 bytes por fila (JSON serialization de los tags). En millones de filas son MB extras — aceptable.
- `JSON_VALUE` en T-SQL es O(n) sobre el string — para queries comunes con WHERE filter es fast enough.
- NO crear índice (Fabric Lakehouse / Delta no soporta índices tradicionales — Delta data skipping ya cubre).

## Multi-tenant futuro

El pipeline puede correr para varios tenants. La col `Tags_json` es agnóstica — se aplica a cualquier tag key que aparezca en Tags. NO hardcodear keys específicas (ej: NO crear cols separadas `tag_application_service`, `tag_project`, etc.). El approach con JSON string + JSON_VALUE en consumer es multi-tenant ready.

## Reglas del proyecto

1. Antes de cambiar el pipeline, validar con Juan que no rompe consumers existentes (FinAiOps app, dashboards, reports).
2. NO ejecutar el rebuild contra prod sin sanity check primero — probar en dev/staging si existe.
3. Documentar en STATE.md del proyecto FOCUS (o equivalente).
4. Una vez deployed, avisar a Juan que el Explorer FinAiOps puede usar el JOIN con JSON_VALUE — eso completa el "camino B".

## Deliverables esperados

1. **Notebook actualizado** con la línea `to_json(col("Tags"))` agregada.
2. **Schema de silver_focus_cost validado** con la nueva col.
3. **Smoke test desde T-SQL endpoint** mostrando que JSON_VALUE funciona.
4. **Commit en repo del pipeline** con mensaje claro.
5. **STATE.md update** registrando la nueva col disponible.
6. **Aviso a Juan** que puede volver a la sesión FinAiOps a completar el camino B del Explorer.

## Lo que NO se toca

- La col existente `Tags` (MapType) — se mantiene tal cual para backward compat.
- El esquema FOCUS canónico — `Tags_json` es una col extension (`x_`-like) que coexiste.
- Las tablas downstream (`monthly_spend_by_tag`, `daily_spend_by_tag`) — siguen siendo útiles para queries tag-only sin breakdown por recurso.

## Empezá

1. `cd ~/FOCUS && ls` para orientarte
2. Leé el STATE.md del proyecto pipeline (o equivalente)
3. Encontrá el notebook que produce silver_focus_cost (probablemente `silver_focus_cost.ipynb` o similar)
4. Agregá la línea `withColumn("Tags_json", to_json(col("Tags")))` en el lugar correcto del DAG
5. Test local si es posible
6. Coordiná con Juan para rebuild contra prod
7. Validá schema + smoke test
8. Commit + STATE.md update
9. Avisame a Juan que listo

Cuando termines, devolveme un resumen: cómo quedó, qué validaste, qué smoke test corriste, link al commit.

```

```
