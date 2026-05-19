# Resync schedule de los 7 Cost Management exports → 00:20 UTC

**Para vos (Juan), manual en Azure Portal — 5 min.**

## Estado actual

Los 7 exports corren a horas distintas (spread ~14h):

| Sub                 | Última corrida observada UTC |
| ------------------- | ---------------------------- |
| 12K                 | 14:08                        |
| TI724-AI-PRUEBAS    | 15:41                        |
| TI724-AI-PRODUCCION | 15:54                        |
| TI724-PRODUCCION    | 17:16                        |
| FinOps              | 17:23                        |
| CLIENTES-PRODUCCION | 18:46                        |
| TI724-PRUEBAS       | 03:42 (día siguiente)        |

## Objetivo

Todos a **00:20 UTC** (= 19:20 Colombia día anterior).

## Pasos por cada export

1. Abrir Portal → `Cost Management + Billing`.
2. Sidebar `Cost Management` → `Exports`.
3. Click en cada export. Sus nombres deberían contener algo así:
   - `focus-test-export` (FinOps, sub legacy)
   - `exports-12k` o similar
   - `exports-clientes-prod`
   - `exports-ti724prod`
   - `exports-ti724pru`
   - `exports-ti724aiprod`
   - `exports-ti724aipru`
4. En cada uno → `Edit` → buscar la sección Schedule.
5. Cambiar **Time of day** a `00:20` UTC.
6. Guardar.

## Verificación post-cambio (mañana 19-may)

Yo corro esto mañana 19-may después de las 02:00 UTC para confirmar que todos los exports corrieron entre 00:20 y 00:30:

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

Esperado: TODOS con timestamps `2026-05-19T00:2X:XX` (alrededor de 00:20 UTC).

## Pipeline `dp_post_hub`

✅ **Ya cambiado a 01:00 UTC** via Fabric API (2026-05-18 noche). Schedule confirmado:

```
configuration.times: ["01:00"]
```

## Resultado esperado

- Próxima madrugada (19-may UTC): 7 exports a 00:20 UTC + pipeline a 01:00 UTC.
- Data D-1 lista a las ~01:30 UTC = 20:30 Colombia del 18-may (o 03:30 UTC = 22:30 Colombia si el pipeline tarda en correr).
- Próximo re-medir undercount: pasado mañana 20-may para ver si D-1 ya converge cerca del 100% del baseline.
