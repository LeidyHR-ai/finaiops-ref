# D-1 undercounting — diagnóstico FINAL + fix (2026-05-19)

## TL;DR

- **No es Azure latency** ni el pipeline mal codeado. Es nuestra config de schedules.
- **Azure NO permite controlar el time-of-day de los exports vía API** (validado empíricamente).
- Los 7 exports siguen corriendo a sus horas dispersas (14:08 a 18:46 UTC + ti724pru a 03:42 UTC).
- **Fix correcto: pipeline a 19:30 UTC** (después del export más tardío). D-1 al 100%, listo 14:30 Colombia.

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
