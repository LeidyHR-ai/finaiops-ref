# Azure Cost Management export — checklist para D-1 undercounting

Para vos (Juan), abrir Azure Portal y revisar manualmente — son 5 minutos.

## Por qué

El export FOCUS de Azure CM puede estar configurado en una de varias modalidades. La modalidad determina si el pipeline tiene chance de obtener data actualizada de días pasados o no.

## Pasos

### 1. Abrir Portal → Cost Management + Billing

URL: https://portal.azure.com → buscar "Cost Management + Billing".

Si tenés varios billing accounts, elegir el de TI724.

### 2. Cost Management → Exports

Sidebar: `Cost Management` → `Exports`.

Buscar el export que escribe a la storage account que después lee el pipeline `~/FOCUS/`.

### 3. Verificar tipo de export

Click en el export. Mirar:

**Export type:**

- `Daily export of month-to-date costs` ✅ — mejor para nuestro caso (re-exporta todo el mes en cada corrida → backfill automático)
- `Weekly export of week-to-date` ⚠ — re-exporta semana, OK pero menos granular
- `Monthly export of last month` ❌ — solo se actualiza al cierre del mes, pierde updates intra-mes

**Schedule:**

- Hora de ejecución (UTC). Anotala.
- Frecuencia.

**Storage destination:**

- Storage account + container + path. Confirmar que es el mismo path que lee `~/FOCUS/`.

**File format:**

- CSV o Parquet. Si es Parquet con `Overwrite data in destination` activado → al re-exportar, los archivos viejos del mes se sobrescriben.

### 4. Anotar todo

Reportame:

- Tipo de export exacto
- Hora UTC
- Frecuencia
- ¿Overwrite o append en destination?
- Cuándo fue la última corrida exitosa

## Interpretación rápida

| Configuración         | Diagnóstico                                     | Acción sugerida                                              |
| --------------------- | ----------------------------------------------- | ------------------------------------------------------------ |
| Daily MTD + Overwrite | Export OK, problema en pipeline (no re-procesa) | Fix en `~/FOCUS/`: forzar re-procesamiento de últimos N días |
| Daily MTD + Append    | Export crea data duplicada/stale                | Fix en Azure: cambiar a Overwrite                            |
| Weekly o Monthly      | Export tarda en actualizar                      | Cambiar a Daily MTD                                          |
| Solo OneTime export   | Bug obvio                                       | Crear Daily MTD                                              |

## Lo que NO se hace acá

- NO cambiar la config sin antes coordinar el cambio con FinAiOps + pipeline.
- NO modificar la storage destination.
- Solo lectura.

Cuando termines la inspección, pegame los datos y armo la siguiente acción.
