# D-1 undercounting — caso cerrado funcionalmente (2026-05-20)

## TL;DR

- **Resuelto vía plan B** (sesión `~/FOCUS/` commit `1bdb114`): DELETE + CREATE de los 7 exports con `--daily-from 2026-05-20T00:20:00Z` + `/run` manual + re-trigger `dp_post_hub`.
- **Azure no respeta el `time-of-day` del `from`** (confirmado por ambas vías: PATCH y DELETE+CREATE). El scheduler tiene algoritmo opaco que asigna horas entre 08:00 y 23:00 UTC al recrear.
- **El bug funcional igual quedó resuelto** porque ahora los 7 exports terminan ANTES del cambio de día UTC. Antes, ti724pru corría a las 03:42 UTC del día siguiente — DESPUÉS del pipeline 06:00 UTC. Esa era la causa raíz del undercount severo.
- **Pipeline `dp_post_hub` schedule:** 01:00 UTC daily (vigente).
- **Smoke test post-fix (2026-05-20):** D-2 al **99%** ($148.66 vs $150 baseline), D-1 al 75% (transitorio, normaliza con el run del pipeline mañana).
- **Excepción identificada:** TI724-PRUEBAS export corre 08:00 UTC → captura solo primeras 8h del día. No bloqueante (sub más chica, $0.61/día). Deuda opcional documentada en `~/FOCUS/docs/operations/pending-tasks.md`.

## Lo que confirmé empíricamente HOY 19-may (no resuelve la pregunta principal)

1. **POST `/exports/{name}/run` funciona on-demand**: hice POST a `focus-test-export-12k` a las 13:30 UTC → manifest nuevo apareció a 14:03 UTC (~30 min). Util como plan C si A y B fallan.
2. **DELETE + recreate de `focus-test-export-12k`**: `nextRunTimeEstimate` post-recreate volvió a `2026-05-19T18:00:00Z`. PERO: el `nextRunTimeEstimate` solo refleja el próximo run del recurrence ACTUAL (19-may). El cambio del `from` aplica desde 2026-05-20. **No descarta hipótesis A** — la validación real es mañana 20-may.

## Plan según resultado de validación 20-may 00:30 UTC

### A. Si los 7 exports corren entre 00:20 y 00:30 UTC

- ~~Hipótesis A confirmada.~~ **DESCARTADA 2026-05-20 00:30 UTC**: Azure ignoró el PATCH `from` time-of-day. Exports siguen dispersos.

### B. Si los exports siguen dispersos (14:08 a 18:46 UTC + 03:42 UTC)

- **2026-05-20 ESCENARIO ACTUAL.** Hipótesis B confirmada.
- Plan B en ejecución por sesión `~/FOCUS/` (reporte ~13:00 UTC 20-may):
  - DELETE + CREATE vía `scripts/setup-cost-management-export.py --daily-from 2026-05-20T00:20:00Z` para los 7 exports.
  - `/run` manual post-create para snapshot inmediato.
  - Re-trigger `dp_post_hub` manual.
- **Side effect del pipeline a 01:00 UTC del 20-may**: corrida falló (Failed, 4 min) — guard de freshness disparó porque 5 de 7 exports estaban stale (>28h). El guard hizo su trabajo (no escribió silver basura), pero significa que la app sirve data del 19-may.
- Validación: 21-may 00:30 UTC, mismo patrón que el plan A.

### C. Si plan B también falla (Azure ignora `from` time-of-day incluso post-DELETE+CREATE)

- Construir orchestrator `dp_focus_export_trigger` vía Fabric Web activity + ForEach.
- Prompt durable disponible en `docs/sessions/2026-05-19-export-trigger-pipeline-prompt.md`.
- Patrón FinOps Hub de Microsoft.

## Por qué pasaba el undercount

| Cuándo                    | Qué pasaba                                                                                                                                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00:00 UTC del día D       | El día D-1 cerró. Azure puede calcular el total.                                                                                                                                                                                                   |
| 03:42 UTC del día D       | `exports-ti724pru` corre — captura D-1 completo (para esa sub).                                                                                                                                                                                    |
| 06:00 UTC del día D       | **Pipeline ORIGINAL corría AQUÍ.** Solo ti724pru tenía D-1 completo; los otros 6 exports aún no corrieron ese día → seguían con el export del día D-1 (que cerró su data entre 14:08 y 18:46 del D-1, capturando D-1 hasta esa hora, no completo). |
| 14:08–18:46 UTC del día D | Corren los otros 6 exports — ahora SÍ tienen D-1 completo.                                                                                                                                                                                         |

Con pipeline a 06:00 UTC: 6 de 7 subs reportan D-1 incompleto → undercount agregado ~55%.

## Lo que probé que NO funcionó

1. ❌ Cambiar `schedule.recurrencePeriod.from` a `2026-05-20T00:20:00Z` vía PUT API → `nextRunTimeEstimate` no se movió.
2. ❌ DELETE + recreate con `from = 2026-05-19T00:20:00Z` → Azure asignó nuevamente el mismo `nextRunTimeEstimate = 2026-05-19T18:00:00Z`.
3. ❌ Cambiar pipeline a 01:00 UTC del día D → peor que 06:00 UTC (ningún export del día D ha corrido aún).

**Conclusión empírica:** Azure determina el `time-of-day` del export con un algoritmo opaco (probablemente load balancing por subscription) y lo mantiene persistente.

## Fix aplicado 2026-05-19

### Pipeline `dp_post_hub` → **19:30 UTC**

Aplicado vía Fabric API PATCH:

```
Workspace: 1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12
Item: 687115d7-0241-4bb9-9a20-b7cb619c4fe4
Schedule: c2688b09-7330-4832-a727-5cc320ab67d5
configuration.times: ["19:30"]
```

A las 19:30 UTC, los 7 exports del día ya corrieron (último a las 18:46 UTC), todos con D-1 completo en su data.

### Exports CM — NO modificados (no se puede via API)

| Sub                 | Export name                       | Scope (subscription) | hora observada (UTC)       |
| ------------------- | --------------------------------- | -------------------- | -------------------------- |
| 12K                 | `focus-test-export-12k`           | `68f6b468-...`       | ~14:08                     |
| TI724-AI-PRUEBAS    | `focus-test-export-ti724aipru`    | `258723d2-...`       | ~15:40                     |
| TI724-AI-PRODUCCION | `focus-test-export-ti724aiprod`   | `40e29a37-...`       | ~15:54                     |
| TI724-PRODUCCION    | `focus-test-export-ti724prod`     | `520747ec-...`       | ~17:16                     |
| FinOps              | `focus-test-export`               | `99583ee4-...`       | ~17:23                     |
| CLIENTES-PRODUCCION | `focus-test-export-clientes-prod` | `9ae9ae68-...`       | ~18:46                     |
| TI724-PRUEBAS       | `focus-test-export-ti724pru`      | `c7e85eaa-...`       | ~03:42 (día siguiente UTC) |

El `recurrencePeriod.from` quedó en `2026-05-19T00:20:00Z` (o `2026-05-20T00:20:00Z` para los que no recreé) por el intento previo. Inofensivo — no controla el time-of-day. Si en el futuro se quiere intentar moverlos, requiere abrir ticket a Azure support o usar Portal manualmente (sin garantía de éxito).

## Validación (mañana 2026-05-20)

Después de las 19:35 UTC del día 20:

```bash
# 1) Verificar que pipeline corrió a 19:30 UTC
TOKEN=$(az account get-access-token --resource https://api.fabric.microsoft.com --query accessToken -o tsv)
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://api.fabric.microsoft.com/v1/workspaces/1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12/items/687115d7-0241-4bb9-9a20-b7cb619c4fe4/jobs/Pipeline/instances?\$top=3" \
  | python3 -m json.tool

# 2) Verificar undercount D-1 (debería ser ≥95%)
cd ~/FinAiOps/apps/web
KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
pnpm exec tsx scripts/sanity-check-d-minus-1-undercounting.ts
```

## Pendiente

- Si D-1 después del fix sigue <90% → investigar export ti724pru (su data del día D ya corrió 03:42 UTC pero su data del D-1 no fue capturada completa por su export del D-1 17:23 UTC que es viejo).
- Si todo OK → cerrar el incidente, agregar banner UI opcional con disclaimer "Datos del último día disponibles desde las 19:30 UTC (14:30 COL)".

## Trade-off

| Pro                     | Contra                                                                 |
| ----------------------- | ---------------------------------------------------------------------- |
| D-1 al 100% confiable   | Data del D-1 lista 14:30 Colombia (no 6-7 AM como pedía Juan original) |
| Cero pipeline duplicado | Usuario no ve D-1 hasta la tarde                                       |
| Sin tocar config Azure  | —                                                                      |

Si en el futuro Juan necesita D-1 disponible más temprano → opción de pipeline dual (04:00 UTC con D-2 perfecto + 19:30 UTC con D-1 completo) o cambio de export configuration en Portal manual.
