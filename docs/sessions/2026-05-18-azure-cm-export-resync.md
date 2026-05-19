# Resync schedule de los 7 Cost Management exports → 00:20 UTC

## Estado actual (2026-05-19)

✅ **PUT API aplicado a los 7 exports** vía `az rest` con `recurrencePeriod.from = 2026-05-20T00:20:00Z`. Todos respondieron 200 con el `from` actualizado.

⚠ **`nextRunTimeEstimate` NO se movió** en ninguno — sigue mostrando los horarios viejos del 19-may (18:00 a 23:00 UTC, salvo TI724-PRUEBAS que muestra 20-may 08:00).

Esto puede ser por una de dos razones:

- **(A)** Azure programa la hora del día basándose en `recurrencePeriod.from`, pero solo aplica el cambio a partir de la fecha del nuevo `from` (20-may 00:20 UTC). Hoy 19-may todavía cae en el recurrence anterior → corren a su hora vieja. A partir de mañana, deberían correr a 00:20 UTC.
- **(B)** Azure ignora la hora del `from` y determina el time-of-day con algún algoritmo interno (basado en hora de creación o load balancing). El `from` solo controla la fecha de inicio del recurrence.

**Hipótesis A es la apuesta razonable.** Mañana 20-may después de las 00:30 UTC se confirma.

## Lo que NO funcionó

- Cambiar el campo `schedule.recurrencePeriod.from` a una hora específica (00:20 UTC) NO movió inmediatamente el `nextRunTimeEstimate`.
- El schedule de Cost Management Exports **no tiene un campo "time of day" explícito** en la API. Solo `recurrence` (Daily/Weekly/Monthly), `recurrencePeriod.from/to` y `status`.

## Estado de los 7 exports (post-PUT API 2026-05-19)

| Sub                 | Export name                       | Scope (subscription)                   | rootFolderPath          | recurrencePeriod.from  |
| ------------------- | --------------------------------- | -------------------------------------- | ----------------------- | ---------------------- |
| 12K                 | `focus-test-export-12k`           | `68f6b468-6614-42d5-9feb-72c39e1f68d4` | `exports-12k`           | `2026-05-20T00:20:00Z` |
| FinOps              | `focus-test-export`               | `99583ee4-7198-4398-a886-2733adb2c918` | `exports`               | `2026-05-20T00:20:00Z` |
| CLIENTES-PRODUCCION | `focus-test-export-clientes-prod` | `9ae9ae68-441a-47bc-b987-3fc73a24bae8` | `exports-clientes-prod` | `2026-05-20T00:20:00Z` |
| TI724-PRODUCCION    | `focus-test-export-ti724prod`     | `520747ec-4e9d-4031-99f4-e4b4ae750bae` | `exports-ti724prod`     | `2026-05-20T00:20:00Z` |
| TI724-PRUEBAS       | `focus-test-export-ti724pru`      | `c7e85eaa-6ca4-44ab-9af5-b97fbb6e1d8b` | `exports-ti724pru`      | `2026-05-20T00:20:00Z` |
| TI724-AI-PRODUCCION | `focus-test-export-ti724aiprod`   | `40e29a37-2c79-4947-bb75-4a29faf520dd` | `exports-ti724aiprod`   | `2026-05-20T00:20:00Z` |
| TI724-AI-PRUEBAS    | `focus-test-export-ti724aipru`    | `258723d2-da64-4ec5-a36d-ef94a7aab5d5` | `exports-ti724aipru`    | `2026-05-20T00:20:00Z` |

API usada: `Microsoft.CostManagement/exports?api-version=2025-03-01`.

## Pipeline `dp_post_hub` en Fabric

✅ **Cambiado a 01:00 UTC** via Fabric API PATCH (2026-05-18 noche).

```
Workspace: 1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12
Item: 687115d7-0241-4bb9-9a20-b7cb619c4fe4
Schedule: c2688b09-7330-4832-a727-5cc320ab67d5
configuration.times: ["01:00"]
```

## Validación post-cambio (mañana 20-may después de las 00:30 UTC)

Correr este snippet y verificar que **todos los timestamps están entre 00:20 y 00:30 UTC**:

```bash
for prefix in exports exports-12k exports-clientes-prod exports-ti724prod \
              exports-ti724pru exports-ti724aiprod exports-ti724aipru; do
  latest=$(az storage blob list --account-name focusdevlanding --container-name focus-test \
    --prefix "$prefix/" --auth-mode login --num-results 500 \
    --query "[?contains(name, 'manifest.json')].properties.lastModified" -o tsv \
    | sort -r | head -1)
  echo "$prefix → $latest"
done
```

**Caso éxito (hipótesis A confirmada):**

- Los 7 timestamps están cerca de 00:20 UTC del 20-may.
- Re-correr `apps/web/scripts/sanity-check-d-minus-1-undercounting.ts` después del pipeline (01:00 UTC) — D-1 debería estar ≥95% del baseline.

**Caso fracaso (hipótesis B confirmada):**

- Los timestamps siguen dispersos como antes (14:08 a 03:42 UTC).
- Plan B: eliminar y recrear los 7 exports con un script que use el `from` ajustado al timing exacto que queremos.

## Si hay que recrear (plan B)

Modificar `~/FOCUS/scripts/setup-cost-management-export.py` para:

1. DELETE de cada export existente.
2. POST de creación con `recurrencePeriod.from = <YYYY-MM-DD>T00:20:00Z` (donde la fecha es hoy o ayer).
3. Verificar `nextRunTimeEstimate` post-creación apunta a 00:20 UTC del día siguiente.

Esto puede ser invasivo (perder backfill exports asociados). Coordinar con sesión paralela `~/FOCUS/` antes de ejecutar.

## Set legacy `numerario-focus-*` (NO modificar)

Hay otros 7+ exports nombrados `numerario-focus-*` que escriben a `focusdevlanding/bronze/ti724/`. Estos están asociados a la marca pausada Numerario y NO los lee el pipeline `dp_post_hub` de FinAiOps. **No tocar**.
