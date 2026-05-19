# D-1 data undercounting — síntoma, hipótesis y plan de fix

**Status:** abierto. NO fixed aún. Documentación durable para sesión futura.

**Reportado por:** Juan, 2026-05-18.

## Síntoma

En todos los menús que muestran gasto por día (Overview, Spending, Trends, Anomalies, Explorer cuando granularity=day), **el último día disponible reporta consumo menor al real**. Cuando vuelven a mirar 24-72h después, el valor de ese mismo día sube. Es decir: el dato D-1 se subestima cuando se observa en D; converge al valor real recién varios días después.

## Por qué pasa (problema conocido en FinOps Azure)

Azure Cost Management calcula los charges de un día con varias horas/días de delay porque:

1. **Servicios pay-per-use con conciliación tardía**: storage, networking, ciertas APIs reportan uso final 24-48h después del consumo.
2. **Marketplace charges**: ISVs (Databricks, Snowflake, etc.) suben sus charges con su propio schedule.
3. **Commitments y ajustes**: rebates, credits, ajustes contables se aplican retroactivamente.
4. **Tax y currency conversion**: pueden recalcularse al cierre del período.

**Comportamiento típico:**

| Edad del día    | Completitud aproximada |
| --------------- | ---------------------- |
| D-1 visto en D  | 70-90%                 |
| D-2 visto en D  | 95-99%                 |
| D-3 visto en D  | 99-100%                |
| D-7+ visto en D | 100% estable           |

## Hipótesis de Juan

a) **El export de FOCUS corre antes de lo necesario** — Azure CM aún no terminó de calcular D-1.
b) **El pipeline `~/FOCUS/` carga en tiempo no acorde** — corre la ingesta antes de que el export esté listo, o no re-procesa días anteriores.
c) **Ambos.**

## Diagnóstico cerrado 2026-05-18 (sanity + inspección storage)

**Sanity SQL vs prod TI724:**

- D-1 (2026-05-18) reporta $71.33 vs $159.61 baseline (mismo weekday hace 2 semanas) = **44.7%** → undercount ~55%.
- D-2 a D-12 son consistentes (~100-110% baseline) — el undercount es ESPECÍFICO de D-1.
- Categorías afectadas: todas. Compute 47%, Storage 35%, Management 11%, Other 38%, etc.

**Azure CM export (descubierto via `az storage` CLI):**

- Storage: `focusdevlanding/focus-test/exports/focus-test-export/YYYYMMDD-YYYYMMDD/`.
- Tipo: **Daily MTD** (cada día reescribe TODO el mes en curso, no append).
- Schedule: diario ~17:23 UTC. 18 corridas consistentes en mayo (verificadas).
- Última corrida: `2026-05-18T17:23:53 UTC`.
- El export tiene la data actualizada (incluye charges retroactivos que Azure recalcula).

**Pipeline `dp_post_hub`:**

- Schedule: diario 06:00 UTC (12h después del último export del día anterior).
- Pattern de ingesta: a confirmar en sesión paralela `~/FOCUS/` con el prompt `docs/sessions/2026-05-18-d-minus-1-pipeline-inspection-prompt.md`.

**Conclusión técnica corregida (post-revisión de Juan 2026-05-18):**

Diagnóstico ANTERIOR equivocado: asumí que el bug era latencia upstream de Azure CM. **El bug real es nuestra config — los 7 exports per-sub corren a horas COMPLETAMENTE distintas:**

| Sub                 | Última corrida UTC (2026-05-18) |
| ------------------- | ------------------------------- |
| 12K                 | 14:08                           |
| TI724-AI-PRUEBAS    | 15:41                           |
| TI724-AI-PRODUCCION | 15:54                           |
| TI724-PRODUCCION    | 17:16                           |
| FinOps              | 17:23                           |
| CLIENTES-PRODUCCION | 18:46                           |
| TI724-PRUEBAS       | 03:42 (del día siguiente)       |

Spread ~14h. El pipeline corre 06:00 UTC ingiriendo un patchwork: algunas subs con data del 14:08 UTC (apenas media jornada efectiva del día UTC en curso), otras con data del 03:42 del día siguiente (más completa). Resultado: D-1 al 48% en agregado porque algunas subs capturaron muy poco.

El pipeline `02_load_silver.py` está bien hecho (overwrite + dedup keep-newest + monthly-over-daily priority). El bug es UPSTREAM en nuestra configuración de los schedules de exports, NO en Azure.

**Fix correcto (propuesto por Juan):**

- Sincronizar TODOS los 7 exports a hora coherente: **00:20 UTC** (20 min después de medianoche UTC, cuando Azure cerró el día UTC).
- Pipeline `dp_post_hub` corre 40 min después: **01:00 UTC** (en vez de 06:00 UTC).
- Resultado: data D-1 lista a las ~01:30 UTC = 20:30 Colombia del día anterior. Mucho antes del 6-7 AM Colombia que era el target original.

Hipótesis (a) parcialmente correcta: el export NO está mal por Azure, está mal por NUESTRA config (timing).
Hipótesis (b) parcialmente correcta: el pipeline está bien técnicamente, está mal por su schedule arbitrario.
Hipótesis (c): la verdadera — config nuestra en AMBOS lados.

## Diagnóstico (pasos para confirmar cuál aplica)

### 1. ¿Cuándo corre el Azure CM export?

Verificar en Azure Portal → Cost Management → Exports:

- Schedule del export FOCUS configurado
- Hora exacta (típicamente diario a las 03:00–06:00 UTC)
- ¿Es full refresh o append?

### 2. ¿Cuándo corre el pipeline `dp_post_hub`?

Verificar en Fabric:

- Hora de ejecución vs hora del Azure export (debe correr DESPUÉS)
- Si el orchestrator pega los días anteriores o solo el nuevo

### 3. Medir empíricamente la subestimación

Query contra `silver_focus_cost` o `daily_spend_fact`:

```sql
-- Comparar D-1 actual vs D-1 capturado hace N días
-- (necesita snapshots históricos o ejecutar este query varias veces)
SELECT
  ChargePeriodStart,
  SUM(BilledCost) AS total
FROM silver_focus_cost
WHERE ChargePeriodStart >= DATEADD(day, -10, CAST(GETDATE() AS DATE))
GROUP BY ChargePeriodStart
ORDER BY ChargePeriodStart DESC
```

Correrlo hoy y guardar; correrlo en 3 días y comparar. Si los valores antiguos suben, confirma undercounting.

## Opciones de fix (ordenadas por costo)

### Opción 1 — UI banner "datos del último día se actualizan" (RECOMENDADO COMO PRIMER PASO)

Sin tocar pipeline. En todos los charts que muestran D-1, render un disclaimer/tooltip: "El consumo del [fecha] puede subir en las próximas 24-48h hasta finalizar el cierre con Azure".

- **Pro:** zero pipeline change, transparencia inmediata al usuario.
- **Contra:** no arregla la data, solo gestiona expectativa.
- **Estimación:** 1 PR, 2-3h.

### Opción 2 — Re-export con backfill window en el pipeline FOCUS

Cambiar `~/FOCUS/` para que en cada corrida no solo traiga el día nuevo sino que re-exporte/re-procese los últimos N días (típicamente 3 o 7). Cada día, los días "viejos" se actualizan con los charges recién llegados de Azure.

- **Pro:** la data converge progresivamente a valores reales sin acción manual.
- **Contra:** requiere modificación al pipeline (sesión paralela `~/FOCUS/`); aumenta volumen procesado diariamente.
- **Estimación:** 1 sesión `~/FOCUS/`, ~4-6h.

### Opción 3 — Excluir D-1 por default en los charts

Truncar los charts de gasto diario para terminar en D-2 (no en D-1). Solo se ve data estable.

- **Pro:** zero data inestable visible.
- **Contra:** pierde 1 día de visibilidad; UX raro ("¿por qué falta hoy/ayer?").
- **Estimación:** 1 PR, 1-2h.

### Opción 4 — Combinación 1+2 (RECOMENDADO LARGO PLAZO)

Banner + backfill window. El banner avisa, el backfill corrige. Para producto comercial brief-grade es la solución profesional.

- **Estimación combinada:** ~1 día.

## Lo que NO se hace en esta sesión

- NO fixear ahora — Juan abrió esta nota para que la próxima sesión arranque informada.
- NO empezar un nuevo prompt para `~/FOCUS/` sin primero diagnosticar (los pasos del §Diagnóstico).

## Plan sugerido para próxima sesión

1. Sanity script que mida la subestimación real (query SQL §Diagnóstico paso 3) y reporte: "D-1 en TI724 hoy reporta X% del valor estable estimado".
2. Verificar horarios exactos de Azure CM export + `dp_post_hub`.
3. Decidir entre Opción 1 (rápido) y Opción 4 (correcto).
4. Si Opción 4 → coordinar pipeline change con sesión paralela `~/FOCUS/`.

## Por qué afecta confianza comercial

Este producto va a la venta. Un usuario que mira el gráfico hoy y ve $500 para ayer, vuelve mañana y ve $750 para el mismo día — pierde confianza en la herramienta. Antes del go-to-market hay que cerrar esto o al menos avisarlo con disclaimer profesional. Es P1.
