# Contexto del data layer FOCUS — para proyecto frontend

Documento autocontenido para que un proyecto **frontend nuevo** consuma los datos FOCUS que viven en nuestro Microsoft Fabric. Contiene: qué hay, cómo conectarse, qué columnas se pueden leer, qué NO está y qué hace falta cuidar.

**Stack del data layer:** Microsoft Fabric (Lakehouse + Delta tables + SQL analytics endpoint).
**Última actualización:** 2026-04-27.

---

## Qué tenemos disponible

### 1. Tabla maestra (silver) — todos los cargos línea por línea

**Nombre:** `silver_focus_cost`
**Granularidad:** un row por cargo (es la factura desnormalizada, MTD).
**Frecuencia de actualización:** diaria, ~06:30 UTC.
**Volumen actual:** 3 subscriptions Azure (FinOps, 12K, CLIENTES-PRODUCCION), 3 meses de historia (feb-abr 2026). Crece ~1 mes por mes. Microsoft expone hasta 13 meses retroactivos.
**Schema:** ~95 columnas FOCUS (FinOps Open Cost and Usage Specification 1.0r2).
**Naming:** `snake_case` (ej: `billed_cost`, `charge_period_start`, `sub_account_id`). Si el consumidor exige FOCUS-strict (PascalCase), existe la vista `v_focus_cost` con los mismos datos pero columnas como `BilledCost`, `ChargePeriodStart`, etc. Para activarla, aplicar `sql/views/v_focus_cost.sql` al SQL endpoint (1 vez).

### 2. Tablas gold — agregaciones listas para dashboards

| Tabla                      | Granularidad                                                                                   | Para qué sirve                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `daily_spend_fact`         | día × subscription × región × servicio × charge_category × moneda                              | gráfico de gasto diario, drill-down por servicio/sub/región                            |
| `daily_anomaly_baseline`   | día × baseline rolling 30/90 días                                                              | detección de outliers (z-score, flag `is_anomaly`)                                     |
| `monthly_spend_fact`       | mes × subscription × servicio × service_category × charge_category × moneda × pricing_currency | reporte mensual de gasto                                                               |
| `monthly_spend_by_tag`     | mes × tag explotado (incluye bucket `_untagged_`)                                              | gasto por aplicación, por equipo, por proyecto                                         |
| `monthly_commitment`       | mes × commitment                                                                               | uso de Reserved Instances / Savings Plans (purchases/utilized/wasted/coverage_percent) |
| `monthly_invoice`          | mes × billing account                                                                          | totales de factura: total_billed, corrections, taxes, credits                          |
| `monthly_marketplace`      | mes × publisher third-party                                                                    | gasto en publishers de Azure Marketplace                                               |
| `monthly_unit_cost`        | mes × resource_type × sku                                                                      | costo unitario por recurso (cost / quantity)                                           |
| `monthly_savings_rate`     | mes × servicio                                                                                 | (1 - effective_cost / list_cost) por servicio                                          |
| `monthly_carbon_per_spend` | mes × subscription × región (placeholder)                                                      | emisiones (hoy vacío, pendiente Carbon API real)                                       |

### 3. Acceso programático — endpoint SQL

**SQL endpoint FQDN:**

```
p3ujib3glrcuvkb5nr3vvcjxqu-nqvwv6nwbczevjia5re4p6rlpu.datawarehouse.fabric.microsoft.com
```

**Database:** `lh_focus_data`

**Protocolo:** TDS (SQL Server protocol). Requiere ODBC Driver 18 for SQL Server o equivalente.

**Drivers compatibles:**

- Node.js: [`tedious`](https://www.npmjs.com/package/tedious), [`mssql`](https://www.npmjs.com/package/mssql) (recomendado para Next.js)
- Python: `pyodbc` con ODBC Driver 18
- .NET: `Microsoft.Data.SqlClient`

---

## Autenticación

El frontend nuevo **NO debe usar credenciales de usuario humano**. Debe autenticarse con un Service Principal (cuenta de servicio).

### Credenciales del SP de prueba

Hay un SP ya creado y listo para usar: **`sp_kpi_reader_test`** _(nombre legacy
de un producto sibling discontinuado; el SP solo lee Fabric)_

- Tiene rol **Viewer** sobre el workspace `ws-test` en Fabric
- Las credenciales (clientId, clientSecret, tenantId, workspaceId, lakehouseId, sqlEndpoint) están en **Azure Key Vault**:
  - Vault: `kv-kpi-platform` _(nombre legacy del mismo producto discontinuado; sigue siendo el KV físico de Fabric creds)_
  - Secret: `fabric-creds-test`
  - Subscription: `FinOps` (`99583ee4-7198-4398-a886-2733adb2c918`)

### Cómo leer el secret

```bash
az keyvault secret show --vault-name kv-kpi-platform --name fabric-creds-test --query value -o tsv
```

Devuelve un JSON:

```json
{
  "clientId": "e8aeabf7-b60c-4816-b190-61de876d2857",
  "clientSecret": "<...>",
  "tenantId": "0794e87e-5c66-4a45-a83d-6c775a893785",
  "workspaceId": "f96a2b6c-08b6-4ab2-a500-ec49c7fa2b7d",
  "lakehouseId": "6e45a59e-f693-46a6-8915-a0c81a4405b4",
  "sqlEndpoint": "p3ujib3glrcuvkb5nr3vvcjxqu-nqvwv6nwbczevjia5re4p6rlpu.datawarehouse.fabric.microsoft.com"
}
```

**Para producción del frontend** (si va a Azure Container Apps, App Service, etc.): asignar una managed identity al frontend y darle acceso al Key Vault con el rol `Key Vault Secrets User`. Nunca hardcodear el secret en el código.

### Connection string (Node.js / `mssql`)

```typescript
import sql from 'mssql';

const config = {
  server: creds.sqlEndpoint,
  database: 'lh_focus_data',
  authentication: {
    type: 'azure-active-directory-service-principal-secret',
    options: {
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      tenantId: creds.tenantId,
    },
  },
  options: { encrypt: true, trustServerCertificate: false },
};

const pool = await sql.connect(config);
const result = await pool.request().query('SELECT TOP 10 * FROM daily_spend_fact');
```

### Connection string (Python / `pyodbc`)

```python
import pyodbc, json
creds = json.loads(open('creds.json').read())  # del Key Vault

cnx = pyodbc.connect(
    f"Driver={{ODBC Driver 18 for SQL Server}};"
    f"Server={creds['sqlEndpoint']};"
    f"Database=lh_focus_data;"
    f"Authentication=ActiveDirectoryServicePrincipal;"
    f"UID={creds['clientId']};"
    f"PWD={creds['clientSecret']};"
    f"Encrypt=yes;TrustServerCertificate=no;"
)
```

---

## Convenciones importantes

### Naming: snake_case por defecto

Las tablas usan `snake_case` (`billed_cost`, `charge_period_start`). Esto es deliberado por compatibilidad con SQL/Spark/Python. Si el frontend prefiere PascalCase para mostrarlo al usuario final, hace la conversión en el cliente.

Para queries que vengan de catálogos externos en formato FOCUS oficial (PascalCase), usar la vista `v_focus_cost` en lugar de `silver_focus_cost`.

### Multi-subscription en una sola tabla

Las 3 subs (FinOps, 12K, CLIENTES-PRODUCCION) viven juntas en `silver_focus_cost` y en las gold tables. Para distinguirlas, filtrar/agrupar por `sub_account_id` (FOCUS estándar) o `sub_account_name`.

### Tags

Los tags (etiquetas que se ponen a los recursos en la nube, ej: `Application=facturacion`) están en la columna `tags`, tipada como `MapType<string, string>` (estructura nativa de Spark Delta).

**Atención:** desde el SQL endpoint (T-SQL), `MapType` no se consulta directamente con `tags['key']` — esa sintaxis es de Spark SQL. Para T-SQL hay dos caminos:

1. **El frontend trae el row entero** y procesa los tags en código de aplicación (recomendado para UI).
2. Activar pendiente `tags_json` (~10 min de trabajo nuestro) que serializa los tags a JSON string consultable con `JSON_VALUE(tags_json, '$.key')`.

Las gold table `monthly_spend_by_tag` ya hace el explode de tags por mes — para gráficos de "gasto por aplicación", usá esa.

### Moneda

Toda la data está en la moneda original que emite el proveedor (Azure usa USD para subs nuevas, COP/MXN para algunas legacy). No conviene cruzar costos sin filtrar por `billing_currency` o sin convertir.

---

## Lo que NO está en el data layer (no buscar acá)

| Concepto                                    | Dónde está / dónde irá                                                                                   |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| KPIs definidos (formula, target, alertas)   | Backend de FinAIOps (Postgres propio). El data layer entrega la materia prima; el backend la transforma. |
| Presupuestos / forecast                     | Backend de FinAIOps / Cost Management Budgets API (no replicado acá)                                     |
| Alertas / notificaciones                    | Backend de FinAIOps                                                                                      |
| Datos de negocio (revenue, headcount, etc.) | Backend de FinAIOps — ahí se cruzan con los costos para unit economics                                   |
| Recommendations / "save money"              | Azure Advisor API (no replicado acá)                                                                     |
| Datos de otros clouds (GCP, AWS)            | Pendiente — multicloud es la fase 2. Hoy solo Azure.                                                     |

El frontend debe **leer del data layer cosas crudas y agregadas** y resolver inteligencia derivada (KPIs, alertas, recomendaciones) en su propio backend.

---

## Lista de queries de ejemplo

Útiles para arrancar el frontend.

### Total gastado este mes

```sql
SELECT
  SUM(billed_cost) AS total_mes,
  billing_currency
FROM monthly_spend_fact
WHERE charge_period_start = DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)
GROUP BY billing_currency;
```

### Gasto diario últimos 30 días

```sql
SELECT
  charge_period_start AS fecha,
  SUM(billed_cost) AS total
FROM daily_spend_fact
WHERE charge_period_start >= DATEADD(day, -30, GETDATE())
GROUP BY charge_period_start
ORDER BY charge_period_start;
```

### Top 10 servicios por costo este mes

```sql
SELECT TOP 10
  service_name,
  SUM(billed_cost) AS total
FROM monthly_spend_fact
WHERE charge_period_start = DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)
GROUP BY service_name
ORDER BY total DESC;
```

### Anomalías del último día

```sql
SELECT
  charge_period_start,
  sub_account_name,
  service_name,
  billed_cost,
  baseline_30d,
  z_score
FROM daily_anomaly_baseline
WHERE is_anomaly = 1
  AND charge_period_start >= DATEADD(day, -7, GETDATE())
ORDER BY z_score DESC;
```

### Gasto por aplicación (vía tags)

```sql
SELECT
  tag_value AS aplicacion,
  SUM(billed_cost) AS total
FROM monthly_spend_by_tag
WHERE tag_key = 'Application'
  AND charge_period_start = DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)
GROUP BY tag_value
ORDER BY total DESC;
```

---

## Validación / smoke test

Antes de empezar a desarrollar, validar que la conexión funciona:

```bash
# 1. Leer credenciales
az keyvault secret show --vault-name kv-kpi-platform --name fabric-creds-test --query value -o tsv > /tmp/fabric-creds.json

# 2. Test rápido (Python con pyodbc)
python -c "
import pyodbc, json
c = json.load(open('/tmp/fabric-creds.json'))
cnx = pyodbc.connect(f\"Driver={{ODBC Driver 18 for SQL Server}};Server={c['sqlEndpoint']};Database=lh_focus_data;Authentication=ActiveDirectoryServicePrincipal;UID={c['clientId']};PWD={c['clientSecret']};Encrypt=yes;\")
cur = cnx.cursor()
cur.execute('SELECT COUNT(*) FROM silver_focus_cost')
print('rows en silver_focus_cost:', cur.fetchone()[0])
"
```

Si devuelve un número > 0, todo OK.

---

## Coordinación con este repo (FOCUS data layer)

Este documento describe la **interfaz**. El **proyecto frontend NO debe modificar nada del data layer**.

Si el frontend necesita:

- Una columna nueva → pedir cambio acá (scope: ~30 min, una sesión técnica).
- Un agregado nuevo → pedir nuevo gold table acá.
- Más subscriptions / clientes → onboarding script en este repo.
- Cambio de schema FOCUS (subir versión) → decisión documentada en `docs/operations/pending-tasks.md` y memoria del proyecto.

Para coordinar cambios cross-proyecto, abrir issue/sesión en este repo (`/Users/juanperez/FOCUS`).

---

## Resumen ejecutivo

- **1 endpoint SQL** + **1 Service Principal** + **1 Key Vault secret** = acceso completo a la data.
- **8 tablas gold + 1 silver** cubren la mayoría de los reportes esperables sin necesidad de procesar nada en el frontend.
- **Toda la data está en `snake_case`** por defecto. Vista PascalCase disponible si se necesita.
- **No hay KPIs, alertas, ni datos de negocio** acá — el backend de FinAIOps los persiste en su propio Postgres.
- **Datos disponibles hoy:** 3 subscriptions Azure × 3 meses (feb-abr 2026), creciendo automáticamente.
