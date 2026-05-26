# Prompt para sesión `~/FOCUS/` — fixes pendientes del motor de anomalías

**Fecha:** 2026-05-26
**Origen:** sesión paralela FinAiOps cerró los fixes "starter" del producto (`/anomalies` y módulo que la alimenta). Quedan dos cambios de raíz que sólo el pipeline puede resolver. Producto NO los puede tapar más sin perder fidelidad de datos.

Copy/paste el bloque debajo a una sesión Claude Code parada en `~/FOCUS/`. El prompt es autocontenido — la otra sesión no conoce el contexto de FinAiOps de esta conversación.

---

## Inicio del prompt

````
# Tarea: motor de anomalías — two-sided + clamp z-score

## Contexto

`daily_anomaly_baseline` la consume el producto FinAiOps (sesión
paralela `~/FinAiOps/`). Acabo de cerrar 5 fixes del lado del producto
(commits 2cb9daf, 5885b01, c40408a, c730b20 en `~/FinAiOps/`): agrupar
días consecutivos como eventos, ordenar por $impacto, link a Explorer
con contexto, quitar columna z máx visible, rebrand a "Score de
desvío". Detalle en `~/FinAiOps/docs/STATE.md` sección "Incidentes
recientes 2026-05-26".

Dos cosas no se pueden arreglar desde el producto y necesitan tocar el
pipeline:

1. **El motor sólo detecta subidas, nunca caídas.** Medido sobre
   últimos 90 días: 85 spikes flagged + 87 drops NO flagged (z<-3 con
   `is_anomaly=0`). El producto pierde ~50% de movimientos relevantes.

2. **El z-score escupe valores absurdos cuando rolling_30d_stddev es
   minúsculo pero no exactamente cero.** Medidos en producción: un
   evento con z=236.419.423.503.525 (notación científica esencialmente
   — dividir por un float de epsilon), otro z=432.357, otros 8 con
   z>100. Son ruido aritmético, no severidad real. El producto ya
   quitó la columna z máx visible pero la severity bucket
   (HIGH/MEDIUM/LOW) sigue usando `MAX(ABS(z_score))` del evento como
   input — los valores extremos siguen mapeando a HIGH artificialmente.

## Archivo a tocar

`notebooks/build_03_build_daily_aggregates.py`, función
`build_daily_anomaly_baseline` (debería estar alrededor de la línea
138).

## Cambio 1: detección two-sided

Buscar la asignación de `is_anomaly` (probablemente línea 190-195):

```python
# ANTES
enriched = enriched.withColumn(
    "is_anomaly",
    when(no_history, lit(False))
    .when(zero_stddev, zero_stddev_anomaly)
    .otherwise(col("z_score") > 3.0),
)
````

Cambiar el `otherwise` para que use el valor absoluto:

```python
# DESPUÉS
enriched = enriched.withColumn(
    "is_anomaly",
    when(no_history, lit(False))
    .when(zero_stddev, zero_stddev_anomaly)
    .otherwise(F_abs(col("z_score")) > 3.0),
)
```

Verificar que `F_abs` ya está importado en el archivo (debería estarlo
porque ya se usa en `deviation = F_abs(...)` línea ~173). Si no, ajustar
import.

## Cambio 2: clampear z_score a [-100, 100]

Después de calcular `z_score` (las líneas alrededor del 179-183 que
hacen `withColumn("z_score", when(...).otherwise(...))`), agregar un
withColumn extra que sobreescriba con la versión clampeada:

```python
# Después del withColumn que define z_score, agregar:
enriched = enriched.withColumn(
    "z_score",
    when(col("z_score") > 100, lit(100.0))
    .when(col("z_score") < -100, lit(-100.0))
    .otherwise(col("z_score")),
)
```

Justificación del cap: cuando rolling_30d_stddev cae al rango de epsilon
del float, `(cost - avg) / stddev` produce valores aritméticamente
inflados que no reflejan severidad real. Cap a ±100 NO afecta la
semántica de los buckets que FinAiOps usa (HIGH = |z|>=4, MEDIUM =
|z|>=3, LOW = resto) porque los z reales de interés viven en [3, ~50].
El cap sólo neutraliza el ruido aritmético.

Comentario inline sugerido para el código:

```python
# Cap z_score a [-100, 100] para neutralizar la inflación aritmética
# que ocurre cuando rolling_30d_stddev cae al rango de epsilon del
# float (la rama zero_stddev sólo atrapa stddev==0 exacto). Medido
# 2026-05-26 desde ~/FinAiOps: 10 eventos en 90d con z>100, uno con
# z=236.419.423.503.525. Cap NO afecta los buckets de severity en el
# producto (HIGH=|z|>=4) porque los z reales de interés viven en [3, ~50].
```

## Contrato con FinAiOps — NO modificar

El producto consume estas columnas de `daily_anomaly_baseline` y
asume estos tipos. NO renombrar, NO cambiar tipos, NO cambiar lógica
de las que no son `z_score` y `is_anomaly`:

| Columna               | Tipo           | Uso en FinAiOps                                                                               |
| --------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| `charge_period_start` | date           | key, range filter                                                                             |
| `sub_account_id`      | string         | key, equality filter                                                                          |
| `service_name`        | string         | key, group                                                                                    |
| `region_id`           | string         | key, group                                                                                    |
| `effective_cost`      | decimal        | impacto = `ABS(effective_cost - rolling_30d_avg)`                                             |
| `rolling_30d_avg`     | decimal        | impacto + display                                                                             |
| `z_score`             | decimal signed | severity bucket via `ABS(z_score)` — el cambio 2 modifica el VALOR pero no shape ni semántica |
| `anomaly_method`      | string         | informativo, no filtra                                                                        |
| `is_anomaly`          | bit (0/1)      | filtro principal, el cambio 1 modifica QUÉ se flag pero no el tipo                            |

`rolling_30d_stddev` y `rolling_90d_avg` también deben mantenerse en
la tabla — aunque el producto no las usa hoy, el chat AI las tiene en
el schema doc.

## Verificación post-deploy

Después de re-correr el pipeline y materializar `daily_anomaly_baseline`:

```sql
-- 1) Confirmar que NO hay z absurdos (cap funcionando)
SELECT MAX(ABS(z_score)) AS max_abs_z, MIN(z_score) AS min_z, MAX(z_score) AS max_z
FROM daily_anomaly_baseline
WHERE charge_period_start >= DATEADD(day, -90, GETUTCDATE());
-- esperar: MAX(ABS(z_score)) = 100 exacto (cap activo)
-- esperar: MIN(z_score) >= -100, MAX(z_score) <= 100

-- 2) Confirmar que ahora se flag-ean caídas (two-sided activo)
SELECT
  SUM(CASE WHEN z_score >  3 THEN 1 ELSE 0 END) AS spikes_flagged,
  SUM(CASE WHEN z_score < -3 THEN 1 ELSE 0 END) AS drops_flagged
FROM daily_anomaly_baseline
WHERE is_anomaly = 1
  AND charge_period_start >= DATEADD(day, -90, GETUTCDATE());
-- esperar: drops_flagged > 0 (antes era 0 absoluto)
-- referencia: pre-fix, drops totales con z<-3 eran 87 en 90d
```

Y por el lado FinAiOps, abrir `/anomalies` en producción y verificar:

- Eventos con caídas (servicios que bajaron mucho) aparecen ahora.
- Severity HIGH/MEDIUM mantiene proporciones razonables.
- Ningún número absurdo en otras columnas (Impacto, z máx ya no se
  muestra en el producto pero pedile a FinAiOps que vuelva a correr
  `measure-z-distribution.ts` post-deploy para confirmar).

## Idempotencia / rollback

`daily_anomaly_baseline` se materializa cada corrida del pipeline
(orchestrator `dp_focus_export_trigger` 06:00 + 10:00 UTC). El cambio
sólo afecta el cómputo, no el shape de la tabla. Si algo sale mal:

- Revertir el commit en `~/FOCUS/` y re-deploy.
- O hacer un fix-forward si el problema es chico.

Sin DDL, sin migration — overwrite de tabla.

## Documentación pedida del lado `~/FOCUS/`

Por favor actualizá lo que corresponda en este repo:

1. Si existe `STATE.md` o equivalente del repo `~/FOCUS/`: agregar
   bloque con fecha 2026-05-26 explicando el cambio en una frase + el
   commit hash una vez creado.

2. En el código del notebook, dejar los comentarios inline propuestos
   arriba (el "Cap z_score..." y la referencia al two-sided).

3. Si el repo `~/FOCUS/` tiene `docs/operations/` o
   `docs/sessions/`, dejar un recap corto del cambio.

Al terminar, decime el commit hash + que el deploy del pipeline corrió
una vez para que actualicemos la nota en `~/FinAiOps/docs/STATE.md`
("RESUELTO 2026-05-XX por commit XYZ en `~/FOCUS/`").

```

## Fin del prompt

---

## Notas para mí (Juan / Claude FinAiOps)

- Cuando vuelva con el commit hash: marcar el item P2 de la tabla de
  deuda como RESUELTO con tachado + fecha + hash, y agregar entrada en
  "Incidentes recientes" cerrando la línea pendiente del 2026-05-26.
- Re-correr `apps/web/scripts/measure-z-distribution.ts` post-deploy
  del pipeline para confirmar que `max_abs_z` ahora cae en [3, 100] y
  no hay z=billones.
- Re-correr `apps/web/scripts/measure-anomaly-distribution.ts` para
  ver el conteo nuevo de drops vs spikes y actualizar la referencia
  numérica que hoy aparece en STATE.md ("87 drops perdidos en 90d").
```
