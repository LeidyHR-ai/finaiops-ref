# Prompt 2 para sesión `~/FOCUS/` — el commit shipped pero no se aplicó en producción

**Fecha:** 2026-05-26 07:24 UTC
**Contexto:** primer prompt (`2026-05-26-focus-pipeline-anomaly-fixes-prompt.md`) cerró commit `02c0115` por la sesión `~/FOCUS/`. La corrida del orchestrator `dp_focus_export_trigger` a las 06:00 UTC materializó `daily_anomaly_baseline` (la tabla avanzó de `last_day=2026-05-25` a `2026-05-26`, `n_rows` creció de 4765 a 4798). Pero las verificaciones SQL muestran que **la lógica nueva NO se aplicó** — el deploy efectivo no llegó al notebook que Fabric ejecuta.

Pegar el bloque debajo en la misma sesión Claude Code de `~/FOCUS/` que hizo el commit `02c0115`.

---

## Inicio del prompt

````
# Tarea: el commit 02c0115 quedó "shipped" en git pero no se aplicó en la corrida de producción

## Estado verificado en producción

Commit 02c0115 (range 1bdb114..02c0115) modificó `notebooks/build_03_build_daily_aggregates.py`
con dos cambios pedidos desde FinAiOps: (1) `is_anomaly` con `F_abs(z_score) > 3.0` para
detectar caídas, (2) clamp `z_score` a [-100, 100].

El orchestrator `dp_focus_export_trigger` corrió a las 06:00 UTC del 2026-05-26 y SÍ
re-materializó `daily_anomaly_baseline`. Evidencia:

- `MAX(charge_period_start)` pasó de 2026-05-25 a 2026-05-26.
- `COUNT(*)` últimos 90d pasó de 4765 a 4798 filas.

Pero las verificaciones de aceptación (medidas a 07:24 UTC en lh_focus_data via SQL endpoint)
FALLAN ambos criterios:

| Métrica | Resultado real | Esperado post-fix |
|---|---|---|
| `MAX(ABS(z_score))` últimos 90d | 236,419,423,503,525.56 | ≤ 100 |
| `MIN(z_score)` últimos 90d | -66,456 | ≥ -100 |
| `drops_flagged` (z<-3 AND is_anomaly=1) | 0 | > 0 |
| `spikes_flagged` (z>3 AND is_anomaly=1) | 93 | similar |

Es decir: el código viejo siguió ejecutándose en la corrida 06:00 UTC pese a que el commit
02c0115 está en main. El .py se modificó pero el código que CORRIÓ es el viejo.

## Hipótesis (orden de probabilidad)

1. **Fabric ejecuta el .ipynb, no el .py.** Si el commit 02c0115 sólo regeneró el .py sin
   regenerar `notebooks/fabric_ipynb/build_03_build_daily_aggregates.ipynb`, el deploy
   efectivo no se aplicó. El CI guardrail "fabric_ipynb in sync with generator" (commit
   `f203fa2`) debería haber bloqueado esto pero quizás se skipeó o falló silenciosamente.

2. **El .ipynb sí se regeneró y commiteó, pero Fabric apunta a una versión cacheada o a otro
   path.** Menos probable porque la materialización SÍ corrió — la conexión al notebook
   funciona, pero ejecuta una versión vieja.

3. **El código del commit 02c0115 tiene un bug semántico** que hace que los cambios no se
   apliquen (ej. `F_abs` no importado donde se usa, o el `withColumn` adicional sobreescribe
   con el mismo valor). Menos probable porque las dos condiciones fallan a la vez —
   sugiere "código viejo" más que "código nuevo roto".

## Diagnóstico paso a paso

1. `git show 02c0115 --stat`. Listar qué archivos tocó el commit. Espera:
   - `notebooks/build_03_build_daily_aggregates.py` MUST aparecer
   - `notebooks/fabric_ipynb/build_03_build_daily_aggregates.ipynb` SHOULD aparecer

   Si SOLO está el .py: **hipótesis 1 confirmada**, ahí está el bug.

2. Verificar el run del CI del commit 02c0115:
   - `gh run list --branch main --limit 5` o equivalente.
   - El guardrail "fabric_ipynb in sync with generator" del commit `f203fa2` ¿pasó en verde
     o se reportó violación pero igual se mergeó?

3. Si hipótesis 1 está confirmada: regenerar el .ipynb desde el .py (probablemente `jupytext
   --to ipynb notebooks/build_03_build_daily_aggregates.py` o el comando que el repo usa),
   commit + push.

4. Si el .ipynb sí está commiteado y la lógica nueva está adentro: el problema está en el
   deploy chain (Fabric workspace `ws-finaiops-prod`, id `1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12`).
   Posible que haya un step manual de deploy a Fabric que no corrió, o un caché por
   invalidar.

## Verificación post-fix-real

Después de aplicar el fix verdadero, esperar la siguiente corrida del orchestrator
(`dp_focus_export_trigger` schedules: 06:00 UTC + 10:00 UTC), y correr contra
`lh_focus_data`:

```sql
-- 1) Cap activo
SELECT MAX(ABS(z_score)) AS max_abs_z, MIN(z_score) AS min_z, MAX(z_score) AS max_z
FROM daily_anomaly_baseline
WHERE charge_period_start >= DATEADD(day, -90, GETUTCDATE());
-- esperar: max_abs_z <= 100, min_z >= -100, max_z <= 100

-- 2) Two-sided activo
SELECT
  SUM(CASE WHEN z_score >  3 THEN 1 ELSE 0 END) AS spikes_flagged,
  SUM(CASE WHEN z_score < -3 THEN 1 ELSE 0 END) AS drops_flagged
FROM daily_anomaly_baseline
WHERE is_anomaly = 1
  AND charge_period_start >= DATEADD(day, -90, GETUTCDATE());
-- esperar: drops_flagged > 0 (referencia pre-fix: 87 drops totales con z<-3 en 90d, todos
-- ignorados por la versión one-sided)
```

Si la corrida 10:00 UTC todavía muestra los números viejos: escalá. No es problema del
notebook sino del deploy chain.

## Documentación pedida

Cuando resuelvas, dejar nota en `~/FOCUS/STATE.md` (o equivalente) con tres campos:

1. **Causa raíz**: qué específicamente no se había deployado / regenerado / aplicado.
2. **Comando o paso del fix**: el command exacto que tuvo que correrse y a quién le toca
   correrlo en futuros cambios.
3. **Prevención**: si el CI guardrail "fabric_ipynb in sync" no atrapó esto, qué cambio
   necesita para atraparlo la próxima vez (ej. mover de "warn" a "fail", o auto-regenerar
   en pre-commit, etc.).

Devolveme el hash del commit del fix + confirmación de que la nueva corrida ya escribió la
lógica nueva. Ahí cierro el P2 en FinAiOps como RESUELTO definitivo y movemos a otra cosa.
````

## Fin del prompt

---

## Para mí (FinAiOps)

Mantener P2 en "EN VALIDACIÓN" en `docs/STATE.md`. La nota del commit `02c0115` shipped queda válida, pero agregar línea explicando que la verificación post-corrida del 26-may falló: el código viejo siguió ejecutándose porque presumiblemente el `.ipynb` no se regeneró. Re-validar cuando la sesión `~/FOCUS/` reporte el commit del fix-del-deploy.

Pendiente al recibir confirmación:

1. Re-correr `/tmp/verify-anomaly-pipeline-fix.ts` con las mismas creds.
2. Correr `apps/web/scripts/measure-z-distribution.ts` y `measure-anomaly-distribution.ts` para sello visual.
3. Cerrar P2 como RESUELTO en STATE.md con los dos commit hashes (`02c0115` el original + el del fix-del-deploy).
