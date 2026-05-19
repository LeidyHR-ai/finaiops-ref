# Prompt — Pipeline orchestrator `dp_focus_export_trigger`

Self-contained. Pegar literal en una sesión nueva de Claude Code en `~/FOCUS/`. El bloque entre triple backticks es el prompt completo.

**Contexto para vos (Juan), antes de pegarlo:** este pipeline dispara los 7 exports a 00:20 UTC vía HTTP (POST `/run`) — único modo de controlar el time-of-day porque Azure no respeta `recurrencePeriod.from`. Al terminar, ejecuta `dp_post_hub`. Patrón estándar Azure-native (FinOps Hub de Microsoft usa esto exacto). Sin GitHub Actions ni dependencias externas.

---

```
Crear pipeline orchestrator `dp_focus_export_trigger` en Fabric para disparar los 7 exports y dp_post_hub a 00:20 UTC

## Contexto del problema

Diagnosticado el 2026-05-19 en sesión FinAiOps: D-1 undercounting ~55% causado por:
- 7 Cost Management exports per-sub corren a horas dispersas (14:08, 15:40, 15:54, 17:16, 17:23, 18:46, 03:42 UTC — spread 14h).
- `dp_post_hub` corre 06:00 UTC → ingiere data parcial.
- **Validado empíricamente:** Azure NO permite controlar time-of-day vía API (PUT + DELETE+recreate ambos fallaron — Azure mantiene la hora con algoritmo opaco).
- **Validado empíricamente:** SÍ se puede disparar exports on-demand con POST .../exports/{name}/run. Manifest nuevo apareció ~30 min después del POST.

Detalle completo: `~/FinAiOps/docs/sessions/2026-05-18-azure-cm-export-resync.md`.

## Lo que hay que hacer

Crear un pipeline NUEVO en Fabric workspace `ws-finaiops-prod` (id `1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12`):

**Nombre:** `dp_focus_export_trigger`

**Schedule:** Daily 00:20 UTC

**Lógica (3 actividades):**

1. **ForEach activity** sobre lista de 7 exports:

   | Sub                 | exportName                          | subscriptionId                         |
   | ------------------- | ----------------------------------- | -------------------------------------- |
   | 12K                 | `focus-test-export-12k`             | `68f6b468-6614-42d5-9feb-72c39e1f68d4` |
   | FinOps              | `focus-test-export`                 | `99583ee4-7198-4398-a886-2733adb2c918` |
   | CLIENTES-PRODUCCION | `focus-test-export-clientes-prod`   | `9ae9ae68-441a-47bc-b987-3fc73a24bae8` |
   | TI724-PRODUCCION    | `focus-test-export-ti724prod`       | `520747ec-4e9d-4031-99f4-e4b4ae750bae` |
   | TI724-PRUEBAS       | `focus-test-export-ti724pru`        | `c7e85eaa-6ca4-44ab-9af5-b97fbb6e1d8b` |
   | TI724-AI-PRODUCCION | `focus-test-export-ti724aiprod`     | `40e29a37-2c79-4947-bb75-4a29faf520dd` |
   | TI724-AI-PRUEBAS    | `focus-test-export-ti724aipru`      | `258723d2-da64-4ec5-a36d-ef94a7aab5d5` |

   Dentro del ForEach, por cada item:
   - **Web activity (HTTP POST)**:
     - URL: `https://management.azure.com/subscriptions/@{item().subscriptionId}/providers/Microsoft.CostManagement/exports/@{item().exportName}/run?api-version=2025-03-01`
     - Method: POST
     - Body: vacío `{}`
     - Authentication: **System-assigned Managed Identity** del workspace
     - Resource (Audience): `https://management.azure.com/`

2. **Wait activity** después del ForEach: **45 minutos**. Los exports tardan ~15-30 min en producir parquets. 45 min es margen seguro.

3. **Execute Pipeline activity** que dispara `dp_post_hub` (id `687115d7-0241-4bb9-9a20-b7cb619c4fe4`). Wait on completion = true.

## Permisos requeridos

La Managed Identity del workspace `ws-finaiops-prod` necesita rol `Cost Management Contributor` o equivalente con permiso `Microsoft.CostManagement/exports/run/action` sobre las 7 subscriptions:

- 68f6b468-6614-42d5-9feb-72c39e1f68d4 (12K)
- 99583ee4-7198-4398-a886-2733adb2c918 (FinOps)
- 9ae9ae68-441a-47bc-b987-3fc73a24bae8 (CLIENTES-PRODUCCION)
- 520747ec-4e9d-4031-99f4-e4b4ae750bae (TI724-PRODUCCION)
- c7e85eaa-6ca4-44ab-9af5-b97fbb6e1d8b (TI724-PRUEBAS)
- 40e29a37-2c79-4947-bb75-4a29faf520dd (TI724-AI-PRODUCCION)
- 258723d2-da64-4ec5-a36d-ef94a7aab5d5 (TI724-AI-PRUEBAS)

Comando (1 vez por sub, ejecutar UNA vez):

    WORKSPACE_OID=$(az rest --method GET --url "https://api.fabric.microsoft.com/v1/workspaces/1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12" -o json | python3 -c "import json,sys; print(json.load(sys.stdin)['workspaceIdentity']['servicePrincipalId'])")
    for sub in 68f6b468-6614-42d5-9feb-72c39e1f68d4 99583ee4-7198-4398-a886-2733adb2c918 9ae9ae68-441a-47bc-b987-3fc73a24bae8 520747ec-4e9d-4031-99f4-e4b4ae750bae c7e85eaa-6ca4-44ab-9af5-b97fbb6e1d8b 40e29a37-2c79-4947-bb75-4a29faf520dd 258723d2-da64-4ec5-a36d-ef94a7aab5d5; do
      az role assignment create --assignee $WORKSPACE_OID --role "Cost Management Contributor" --scope "/subscriptions/$sub"
    done

## Pasos

1. Confirmar que el workspace `ws-finaiops-prod` tiene Managed Identity habilitada. Si no, habilitarla via Portal Fabric → Workspace settings → Identity.
2. Asignar el rol `Cost Management Contributor` a la MI del workspace sobre las 7 subs (script arriba).
3. Crear el pipeline `dp_focus_export_trigger` en Fabric con las 3 actividades.
4. Setear schedule daily 00:20 UTC.
5. Run manual de prueba — verificar que dispara los 7 exports y al terminar ejecuta `dp_post_hub`.
6. Validar que `silver_focus_cost` tiene D-1 completo después de la corrida.

## Patrón

Esto es exactamente el patrón "FinOps Hub" de Microsoft (https://github.com/microsoft/finops-toolkit) — pipeline orchestrator que dispara exports vía HTTP + procesa via Data Factory pipeline. No es un workaround; es la práctica recomendada Azure-native.

## Deliverables

1. Pipeline `dp_focus_export_trigger` creado en `ws-finaiops-prod`.
2. Managed Identity con permisos asignados.
3. Una corrida de prueba exitosa.
4. STATE.md actualizado con el nuevo pipeline + dependencias.
5. Notebook / pipeline JSON committed en `~/FOCUS/` para que esté versionado.

## Lo que YO (FinAiOps) hago después

Cuando confirmes que `dp_focus_export_trigger` funciona y dispara correctamente `dp_post_hub`:

1. Remover el schedule daily de `dp_post_hub` (que ahora estaría duplicado — corre por schedule Y por trigger del orchestrator). Lo dejo solo trigger-based.
2. Documentar el cambio en FinAiOps `docs/STATE.md`.

Avisame cuando termines + link al commit + ID del pipeline nuevo.
```
