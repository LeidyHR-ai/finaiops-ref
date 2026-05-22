# Prompt — Crear gold table `dim_sub_account` (sesión paralela ~/FOCUS/)

Self-contained. Pegar literal en una sesión nueva de Claude Code en `~/FOCUS/`. El bloque entre triple backticks es el prompt completo.

**Contexto para vos (Juan), antes de pegarlo:** este prompt habilita el fix de un hallazgo de Codex round 3 — el LEFT JOIN actual que resuelve `SubAccountId → SubAccountName` en Trends y Explorer escanea `silver_focus_cost` entera (sin filtro temporal) y puede tirar timeout 30s en Fabric SQL endpoint. Una vez deployed esta dim, los lookups dejan de tocar silver y van a una tabla diminuta (10-50 filas). Una vez listo, volvés a la sesión FinAiOps y hacemos el switch del SQL.

---

````
Crear gold table `dim_sub_account` — resolver SubAccountId → SubAccountName sin escanear silver

## Contexto del proyecto

Estás en `~/FOCUS/` (pipeline Microsoft Fabric que produce silver_focus_cost desde bronze FOCUS de Azure Cost Management). El pipeline corre en Fabric notebook Spark y deja silver_focus_cost en `ws-finaiops-prod / lh_focus_data` (workspace prod).

Leé `~/FOCUS/STATE.md` o equivalente antes de hacer nada — debería ser fuente de verdad del pipeline. Memoria persistente en `~/.claude/projects/-Users-juanperez-FOCUS/memory/MEMORY.md` si aplica.

Usuario: Juan (juan.perez@ti724.com). NO programador — explicame en español plano qué vas haciendo.

## El cambio concreto

Crear una tabla NUEVA en `lh_focus_data`:

- **Nombre:** `dim_sub_account`
- **Tipo:** Delta table (gold layer convention)
- **Schema:**
  - `sub_account_id` STRING (PK)
  - `sub_account_name` STRING (último nombre conocido para esa sub)
  - `last_seen` DATE (último ChargePeriodStart donde aparece la sub)
- **Granularidad:** una fila por subscription distinta que haya aparecido alguna vez en `silver_focus_cost`. Para TI724 esperamos 10-50 filas.
- **Refresh:** diario, mismo schedule que silver (06:00 UTC). Source: silver_focus_cost.

## Por qué

El consumer FinAiOps (`apps/web/src/server/services/trends.ts` y `apps/web/src/server/services/explorer.ts`) hace hoy:

```sql
LEFT JOIN (
  SELECT SubAccountId, MAX(SubAccountName) AS SubAccountName
  FROM silver_focus_cost
  GROUP BY SubAccountId
) sa ON sa.SubAccountId = ...
````

Esto se ejecuta en cada request de usuario que pida agrupar por nombre de subscription. Escanea silver entera (~millones de rows en TI724 con history acumulada). Codex round 3 detectó riesgo de timeout 30s en Fabric SQL endpoint.

Con `dim_sub_account` la query se transforma en `LEFT JOIN dim_sub_account` contra una tabla de ~50 filas — instantáneo.

## Approach técnico

Notebook Spark nuevo (o sección dentro del notebook silver):

```python
from pyspark.sql import functions as F

dim = (
    spark.table("lh_focus_data.silver_focus_cost")
    .filter(F.col("SubAccountId").isNotNull())
    .groupBy("SubAccountId")
    .agg(
        # Tomar el nombre del último charge (latest known).
        F.last("SubAccountName", ignorenulls=True).over(
            Window.partitionBy("SubAccountId").orderBy(F.col("ChargePeriodStart").desc())
        ).alias("sub_account_name"),
        F.max("ChargePeriodStart").alias("last_seen"),
    )
    .withColumnRenamed("SubAccountId", "sub_account_id")
)

dim.write.mode("overwrite").saveAsTable("lh_focus_data.dim_sub_account")
```

(Sintaxis exacta a verificar — lo importante es: agrupar por SubAccountId, tomar el SubAccountName más reciente por ChargePeriodStart, materializar como Delta.)

Si Window function complica con groupBy, alternativa equivalente más simple:

```python
from pyspark.sql import functions as F

w = Window.partitionBy("SubAccountId").orderBy(F.col("ChargePeriodStart").desc())
dim = (
    spark.table("lh_focus_data.silver_focus_cost")
    .filter(F.col("SubAccountId").isNotNull())
    .withColumn("rn", F.row_number().over(w))
    .filter(F.col("rn") == 1)
    .select(
        F.col("SubAccountId").alias("sub_account_id"),
        F.col("SubAccountName").alias("sub_account_name"),
        F.col("ChargePeriodStart").alias("last_seen"),
    )
)
dim.write.mode("overwrite").saveAsTable("lh_focus_data.dim_sub_account")
```

## Validación

1. Schema desde T-SQL endpoint:

   ```sql
   SELECT COLUMN_NAME, DATA_TYPE
   FROM INFORMATION_SCHEMA.COLUMNS
   WHERE TABLE_NAME = 'dim_sub_account'
   ```

   Esperado: 3 cols (sub_account_id, sub_account_name, last_seen).

2. Cardinalidad razonable:

   ```sql
   SELECT COUNT(*) AS subs FROM dim_sub_account
   ```

   Esperado: ~10-50 filas para TI724.

3. Cobertura vs silver:

   ```sql
   SELECT COUNT(DISTINCT SubAccountId) AS in_silver,
          (SELECT COUNT(*) FROM dim_sub_account) AS in_dim
   FROM silver_focus_cost
   ```

   `in_dim` debería igualar `in_silver` (cada sub que apareció alguna vez tiene su fila).

4. Sample:
   ```sql
   SELECT TOP 5 sub_account_id, sub_account_name, last_seen
   FROM dim_sub_account
   ORDER BY last_seen DESC
   ```
   Esperado: nombres legibles (no NULL), last_seen recientes.

## Storage / performance

- ~50 filas × 3 strings ≈ <10 KB. Imperceptible.
- Refresh diario: el SELECT con Window function sobre silver es full-scan, pero corre 1 vez al día (job nightly), no en cada request.
- Lectores (FinAiOps): JOIN contra 50 filas es instantáneo.

## Schedule

Agregar al notebook orchestration daily (mismo schedule que silver_focus_cost, 06:00 UTC). Si el orchestrator hace failover, el rebuild de silver Y dim_sub_account deben ser atómicos o ordenados (dim depende de silver).

## Multi-tenant futuro

Cuando llegue Fase 1 multi-tenant, `dim_sub_account` debe ser per-tenant. Posibles approaches:

- Particionar por `tenant_id` (col adicional).
- Una tabla `dim_sub_account` por tenant (schema-per-tenant).

NO bloquear esta sesión por eso — TI724 es single-tenant ahora.

## Reglas del proyecto

1. Antes de cambiar el pipeline, validar que no rompe consumers existentes.
2. NO ejecutar el rebuild contra prod sin sanity check primero.
3. Documentar en STATE.md del proyecto FOCUS (o equivalente).
4. Una vez deployed, avisar a Juan que el switch en FinAiOps puede proceder.

## Deliverables esperados

1. **Notebook actualizado** con la creación de dim_sub_account.
2. **Schema validado** desde T-SQL endpoint (3 cols).
3. **Cardinalidad validada** vs silver (in_silver == in_dim).
4. **Sample inspection** con nombres legibles.
5. **Commit en repo del pipeline** con mensaje claro.
6. **STATE.md update** registrando la nueva tabla disponible.
7. **Aviso a Juan** que el switch en FinAiOps puede arrancar.

## Lo que NO se toca

- `silver_focus_cost` — se mantiene tal cual (sigue siendo la fuente).
- `monthly_spend_by_tag`, `daily_spend_by_tag`, `monthly_spend_fact`, `daily_spend_fact` — sin cambios.
- El schema FOCUS canónico — `dim_sub_account` es una gold table interna del producto, no parte del estándar FOCUS.

## Empezá

1. `cd ~/FOCUS && ls` para orientarte
2. Leé el STATE.md del proyecto pipeline
3. Encontrá el notebook que produce silver_focus_cost
4. Agregá la creación de dim_sub_account como paso adicional (puede ir en el mismo notebook o en uno nuevo `dim_sub_account.ipynb`)
5. Test local si es posible
6. Coordiná con Juan para rebuild contra prod
7. Validá schema + cardinalidad + sample
8. Commit + STATE.md update
9. Avisame a Juan que listo

Cuando termines, devolveme un resumen: cómo quedó, qué validaste, link al commit.

```

```
