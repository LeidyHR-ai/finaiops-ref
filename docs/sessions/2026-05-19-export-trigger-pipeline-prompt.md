# Prompt — Pipeline orchestrator `dp_focus_export_trigger`

Self-contained. Pegar literal en una sesión nueva de Claude Code en `~/FOCUS/`. El bloque entre triple backticks es el prompt completo.

**Contexto para vos (Juan), antes de pegarlo:** este pipeline dispara los 7 daily MTD exports a 04:00 UTC vía HTTP `/run` — único modo de controlar el time-of-day porque Azure no respeta `recurrencePeriod.from`. Al terminar, ejecuta `dp_post_hub`. Patrón estándar Azure-native (FinOps Hub de Microsoft). Sin GitHub Actions ni dependencias externas. **Los exports `*-monthly` NO se orquestan** — corren 1×/mes con schedule automático de Azure.

---

```
Crear pipeline orchestrator `dp_focus_export_trigger` en Fabric

## Objetivo de negocio

Cliente consulta FinAiOps a las 6 AM Colombia (= 11:00 UTC) y debe ver D-1 al 100%.

Cadena temporal target:

    00:00 UTC del día X    → cierra el día X-1
    04:00 UTC del día X    → orchestrator dispara los 7 exports daily MTD on-demand
                              (4h margen para que Azure tenga D-1 completo)
    04:45 UTC del día X    → exports terminan de producir parquets en blob
    04:45 UTC del día X    → orchestrator ejecuta dp_post_hub
    05:15 UTC del día X    → silver_focus_cost actualizado con D-1 al 100%
    11:00 UTC del día X    → 6 AM Colombia, cliente ve D-1 al 100%

## Por qué este patrón (validado los días 19-20 mayo)

- Azure NO respeta el time-of-day del `schedule.recurrencePeriod.from` (PATCH y DELETE+CREATE ambos lo confirmaron). El scheduler asigna horas opacas entre 08:00 y 23:00 UTC.
- POST `/exports/{name}/run` SÍ funciona on-demand: manifest aparece ~30 min después. Validado el 19-may.
- Único modo de controlar el time-of-day es disparar /run nosotros.

Detalle completo: `~/FinAiOps/docs/sessions/2026-05-18-azure-cm-export-resync.md`.

## Lo que hay que hacer

Crear pipeline NUEVO en Fabric workspace `ws-finaiops-prod` (id `1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12`):

**Nombre:** `dp_focus_export_trigger`
**Schedule:** Daily 04:00 UTC

**3 actividades:**

### 1. ForEach activity sobre los 7 daily MTD exports

| Sub                 | exportName                          | subscriptionId                         |
| ------------------- | ----------------------------------- | -------------------------------------- |
| 12K                 | `focus-test-export-12k`             | `68f6b468-6614-42d5-9feb-72c39e1f68d4` |
| FinOps              | `focus-test-export`                 | `99583ee4-7198-4398-a886-2733adb2c918` |
| CLIENTES-PRODUCCION | `focus-test-export-clientes-prod`   | `9ae9ae68-441a-47bc-b987-3fc73a24bae8` |
| TI724-PRODUCCION    | `focus-test-export-ti724prod`       | `520747ec-4e9d-4031-99f4-e4b4ae750bae` |
| TI724-PRUEBAS       | `focus-test-export-ti724pru`        | `c7e85eaa-6ca4-44ab-9af5-b97fbb6e1d8b` |
| TI724-AI-PRODUCCION | `focus-test-export-ti724aiprod`     | `40e29a37-2c79-4947-bb75-4a29faf520dd` |
| TI724-AI-PRUEBAS    | `focus-test-export-ti724aipru`      | `258723d2-da64-4ec5-a36d-ef94a7aab5d5` |

**IMPORTANTE: NO incluir los exports `*-monthly`** — corren 1×/mes para reconciliación retroactiva y los disparamos con el schedule automático de Azure (sin tocar).

Dentro del ForEach, por cada item:
- **Web activity (HTTP POST)**:
  - URL: `https://management.azure.com/subscriptions/@{item().subscriptionId}/providers/Microsoft.CostManagement/exports/@{item().exportName}/run?api-version=2025-03-01`
  - Method: POST
  - Body: vacío `{}`
  - Authentication: System-assigned Managed Identity del workspace
  - Resource (Audience): `https://management.azure.com/`

### 2. Wait activity: 45 minutos

Los exports tardan ~15-30 min en producir parquets. 45 min es margen seguro.

### 3. Execute Pipeline activity

Ejecuta `dp_post_hub` (id `687115d7-0241-4bb9-9a20-b7cb619c4fe4`). Wait on completion = true.

## Permisos requeridos

Managed Identity del workspace `ws-finaiops-prod` necesita rol `Cost Management Contributor` (o equivalente con permiso `Microsoft.CostManagement/exports/run/action`) sobre las 7 subscriptions.

Comando (ejecutar 1 vez):

    WORKSPACE_OID=$(az rest --method GET --url "https://api.fabric.microsoft.com/v1/workspaces/1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12" -o json | python3 -c "import json,sys; print(json.load(sys.stdin)['workspaceIdentity']['servicePrincipalId'])")
    for sub in 68f6b468-6614-42d5-9feb-72c39e1f68d4 99583ee4-7198-4398-a886-2733adb2c918 9ae9ae68-441a-47bc-b987-3fc73a24bae8 520747ec-4e9d-4031-99f4-e4b4ae750bae c7e85eaa-6ca4-44ab-9af5-b97fbb6e1d8b 40e29a37-2c79-4947-bb75-4a29faf520dd 258723d2-da64-4ec5-a36d-ef94a7aab5d5; do
      az role assignment create --assignee $WORKSPACE_OID --role "Cost Management Contributor" --scope "/subscriptions/$sub"
    done

## Pasos

1. Confirmar Managed Identity del workspace habilitada (Portal Fabric → Workspace settings → Identity).
2. Asignar `Cost Management Contributor` a la MI sobre las 7 subs (script arriba).
3. Crear pipeline `dp_focus_export_trigger` con las 3 actividades.
4. Schedule daily 04:00 UTC.
5. Run manual de prueba — verificar que dispara los 7 exports + ejecuta `dp_post_hub`.
6. Validar que `silver_focus_cost` tiene D-1 completo después de la corrida.

## Patrón

Esto es el patrón "FinOps Hub" de Microsoft (https://github.com/microsoft/finops-toolkit). No es un workaround; es la práctica recomendada Azure-native cuando se quiere control del timing del export.

## Schedule de `dp_post_hub` actual

01:00 UTC daily. Cuando el orchestrator esté funcionando y dispare `dp_post_hub` consistentemente:

- Opción A (recomendada): deshabilitar el schedule de `dp_post_hub` (queda solo trigger-based desde el orchestrator).
- Opción B: dejar el schedule como fallback (puede correr 2×/día si orchestrator y schedule no coordinan).

FinAiOps (yo) hace este cambio cuando confirmes que orchestrator funciona end-to-end.

## Calibración del 4h de margen

4h es estimación conservadora basada en observaciones limitadas (snapshots manuales a 01:30 UTC del 20-may capturaron D-1 al 69%, sugiriendo Azure necesita más de 2h pero menos de ~14h).

Si después de 1 semana de operación con orchestrator a 04:00 UTC los exports muestran D-1 consistentemente al 100%, podemos mover a 03:00 UTC para data más temprana. Si muestran D-1 al 90%, mover a 05:00 UTC.

## Deliverables

1. Pipeline `dp_focus_export_trigger` creado en `ws-finaiops-prod`.
2. Managed Identity con permisos asignados.
3. Corrida de prueba exitosa (manual + sanity de silver post-run).
4. STATE.md actualizado con el nuevo pipeline + dependencias.
5. Pipeline JSON committed en `~/FOCUS/` para versionado.

## Lo que YO (FinAiOps) hago después

Cuando confirmes que el orchestrator funciona end-to-end:

1. Cambiar/deshabilitar schedule de `dp_post_hub`.
2. Documentar en FinAiOps `docs/STATE.md` + memoria persistente.
3. Validar D-1 al 100% via sanity script al día siguiente 11:00 UTC.

Avisame cuando termines + link al commit + ID del pipeline nuevo.
```
