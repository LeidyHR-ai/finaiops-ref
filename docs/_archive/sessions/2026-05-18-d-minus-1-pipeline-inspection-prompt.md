# Prompt — Inspección del pipeline `~/FOCUS/` para D-1 undercounting

Self-contained. Pegar literal en una sesión nueva de Claude Code en `~/FOCUS/`. El bloque entre triple backticks es el prompt completo.

**Contexto para vos (Juan):** mientras la sanity SQL en FinAiOps mide cuánto se subestima D-1, en paralelo necesitamos entender cómo opera el pipeline para decidir si el fix va por banner UI, por pipeline backfill, o por ambos.

---

```
Inspección — pattern de ingesta del pipeline ~/FOCUS/ para diagnóstico D-1 undercounting

## Contexto

FinAiOps reportó que el último día disponible (D-1) en silver_focus_cost reporta consumo menor del real. La hipótesis es que el pipeline carga el day sin re-procesar valores antiguos cuando Azure CM termina de calcular charges atrasados. Doc en `~/FinAiOps/docs/sessions/2026-05-18-d-minus-1-data-undercounting.md`.

NO toques nada del pipeline en esta sesión. Solo inspeccionar y reportar.

## Lo que necesito que respondas

### 1. Schedule del pipeline `dp_post_hub`

Mirar la definición del Data Pipeline en Fabric (o equivalente). Reportar:
- Hora exacta de ejecución (UTC)
- ¿Trigger manual o scheduled?
- ¿Hay dependencia explícita del Azure CM export?

### 2. Pattern de ingesta del notebook silver

Mirar el notebook que escribe `silver_focus_cost`. Reportar:
- ¿`mode("overwrite")` o `mode("append")` al escribir la tabla?
- ¿Hay filter por fecha para no re-procesar todo? (ej: solo procesa los últimos N días)
- ¿Source: lee del export Azure (parquet/csv en blob) o de bronze ya cargado?

### 3. Schedule del Azure CM export

Verificar en Azure Portal → Cost Management + Billing → Exports → ver el export FOCUS configurado:
- Tipo: "Daily export of month-to-date" o "Monthly export of last month"?
- Hora del export (UTC)
- Storage destination + estructura de carpetas

### 4. Verificación empírica: ¿el pipeline re-procesa días anteriores?

Query contra silver:

    SELECT
      CAST(ChargePeriodStart AS DATE) AS day,
      COUNT(*) AS rows,
      MAX(_partition_load_time) AS last_loaded  -- si existe esa col
    FROM silver_focus_cost
    WHERE ChargePeriodStart >= DATEADD(day, -10, CAST(GETDATE() AS DATE))
    GROUP BY CAST(ChargePeriodStart AS DATE)
    ORDER BY day DESC

Si `_partition_load_time` no existe, ver si los notebooks dejan algún metadata de cuándo cargaron cada partition. Si Delta Lake con time travel: `DESCRIBE HISTORY silver_focus_cost`.

### 5. Buscar evidencia del pattern

En el repo `~/FOCUS/`:
- Buscar archivos `.ipynb` o `.py` que toquen `silver_focus_cost`.
- Identificar el último step de write.
- Mostrarme el snippet exacto (no abreviado) del `.write` call.

## Entregable

Reporte breve con estas 5 secciones contestadas. NO tomes acción de fix. Yo decido el approach con la data que devuelvas + la sanity SQL que corre en paralelo.

Empezá: `cd ~/FOCUS && ls -la` y leé STATE.md si existe. Después navegá hacia la lógica de silver.
```
