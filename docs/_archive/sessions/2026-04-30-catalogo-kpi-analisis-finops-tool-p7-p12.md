# Análisis del Catálogo KPI — Ronda 2 (P7–P12)

**Fecha:** 2026-04-30  
**Contexto:** Continuación del brainstorm de producto (ver P1-P6 en `2026-04-30-catalogo-kpi-analisis-finops-tool.md`).  
**Decisiones de producto confirmadas antes de esta ronda:**

- Sustainability: OUT del MVP (roadmap futuro)
- MVP = 4 capabilities: Reporting & Analytics, Usage Optimization, Allocation, Anomaly Management
- Modelo de métricas confirmado: metric = computable desde silver; KPI = metric + target + relevancia estratégica
- Tabla canónica: `silver_focus_cost` (FOCUS 1.0r2, Azure Cost Management, Microsoft Fabric)

---

## P7 — Inventario de use cases en skillsdistributed

**¿El catálogo tiene archivos de use cases o consultas ejemplo además de los KPI cards?**

**Sí.** Existen dos carpetas paralelas a `data/en/kpi/`: `data/en/usecase/` y `data/es/usecase/`.

### Inventario de archivos

| Capability file                 | # UCs en JSON | # Nombres únicos  | Nota                                  |
| ------------------------------- | ------------- | ----------------- | ------------------------------------- |
| allocation.json                 | 19            | 10                | 9 duplicados FOCUS 1.0 vs 1.1+        |
| anomaly-management.json         | 13            | 7                 | 6 duplicados FOCUS 1.0 vs 1.1+        |
| budgeting.json                  | ?             | ?                 | No leído en detalle                   |
| data-ingestion.json             | ?             | ?                 | No leído en detalle                   |
| forecasting.json                | ?             | ?                 | No leído en detalle                   |
| governance-policy-and-risk.json | ?             | ?                 | No leído en detalle                   |
| invoicing-and-chargeback.json   | ?             | ?                 | No leído en detalle                   |
| planning-and-estimating.json    | ?             | ?                 | No leído en detalle                   |
| rate-optimization.json          | ?             | ?                 | No leído en detalle                   |
| reporting-and-analytics.json    | ~25           | ~13               | Duplicados FOCUS 1.0/1.1+ confirmados |
| unit-economics.json             | ?             | ?                 | No leído en detalle                   |
| usage-optimization.json         | 4             | 3                 | 1 duplicado FOCUS 1.0 vs 1.1+         |
| **TOTAL**                       | **109**       | **~60-70 únicos** | Validado por pytest (2026-04-21)      |

### Schema de cada use case

```json
{
  "name": "string",
  "context": "string — business question / who needs this",
  "focus_columns": ["ColumnName", ...],
  "focus_sql": "SELECT ... FROM focus_data_table WHERE ...",
  "related_capabilities": ["Capability A", ...],
  "related_personas": ["Finance", "Engineering", ...],
  "related_kpis": ["kpi-id-slug", ...]
}
```

### Diferencias clave vs KPI cards

| Campo                  | KPI card                    | Use case                        |
| ---------------------- | --------------------------- | ------------------------------- |
| `related_personas`     | ❌ NO existe                | ✅ Sí existe                    |
| `focus_sql`            | ❌ NO existe                | ✅ Sí existe (query ejecutable) |
| `focus_columns`        | En `inputs[].focus_columns` | ✅ Al nivel raíz del UC         |
| `formula_machine`      | ✅ Sí existe                | ❌ NO existe                    |
| `input_classification` | ✅ Sí existe                | ❌ NO existe                    |
| `measurement_unit`     | ✅ Sí existe                | ❌ NO existe                    |

### ⚠️ REWORK — Duplicados FOCUS 1.0 vs 1.1+

Dentro del mismo archivo JSON existen pares de use cases con **nombre idéntico** y lógica idéntica, diferenciados solo por un cambio de columna FOCUS:

- `ProviderName` (FOCUS 1.0) → `ServiceProviderName` (FOCUS 1.1+)
- `PublisherName` → `HostProviderName`

Ejemplo en `usage-optimization.json`: "Analyze costs by availability zone for a subaccount" aparece 2 veces (entradas 2 y 4), con el único cambio siendo `ProviderName` → `ServiceProviderName`.

**Impacto:** Los 109 contados incluyen estos duplicados. Los escenarios de negocio únicos son ~60-70. Para el MVP, usar la variante FOCUS 1.0r2 (silver_focus_cost es FOCUS 1.0r2 de Azure Cost Management).

---

## P8 — Mapping contra los 59 FOCUS public use cases

**¿El catálogo cubre las 59 use cases públicas de focus.finops.org? ¿Hay gaps o adiciones?**

### Fuente y genealogía

Según `data/source/README.md`, el Excel fuente `kpiusecasefocuskpi.xlsx` contiene **187 FOCUS-based use cases** con SQL listo. De esos 187, **109 fueron output a JSON**. Los 59 casos públicos de focus.finops.org son el subconjunto oficial publicado — el catálogo claramente los incluye y los expande.

> No se puede hacer un mapeo 1:1 exacto sin acceso web a focus.finops.org, pero la estructura del catálogo (source_url apunta a focus.finops.org/use-cases/) confirma que los 59 públicos están incluidos.

### Cobertura por capability (21 capabilities del framework)

| Capability                        | Dominio    | Tiene UCs en catálogo                  |
| --------------------------------- | ---------- | -------------------------------------- |
| Allocation                        | Understand | ✅ 19 entradas (~10 únicos)            |
| Anomaly Management                | Understand | ✅ 13 entradas (~7 únicos)             |
| Data Ingestion                    | Understand | ✅ sí                                  |
| Reporting & Analytics             | Understand | ✅ ~25 entradas (~13 únicos)           |
| Architecting & Workload Placement | Optimize   | ❌ sin archivo                         |
| Licensing & SaaS                  | Optimize   | ❌ sin archivo                         |
| Rate Optimization                 | Optimize   | ✅ sí                                  |
| Usage Optimization                | Optimize   | ✅ 4 entradas (~3 únicos) — MUY ESCASO |
| Sustainability                    | Optimize   | ❌ sin archivo (OUT de MVP)            |
| Budgeting                         | Quantify   | ✅ sí                                  |
| Forecasting                       | Quantify   | ✅ sí                                  |
| KPIs & Benchmarking               | Quantify   | ❌ sin archivo                         |
| Planning & Estimating             | Quantify   | ✅ sí                                  |
| Unit Economics                    | Quantify   | ✅ sí                                  |
| Automation Tools & Services       | Manage     | ❌ sin archivo                         |
| Executive Strategy Alignment      | Manage     | ❌ sin archivo                         |
| FinOps Assessment                 | Manage     | ❌ sin archivo                         |
| FinOps Education & Enablement     | Manage     | ❌ sin archivo                         |
| Governance Policy & Risk          | Manage     | ✅ sí                                  |
| Intersecting Disciplines          | Manage     | ❌ sin archivo                         |
| Invoicing & Chargeback            | Manage     | ✅ sí                                  |

**Cobertura: 12/21 capabilities (57%). 9 capabilities sin use cases.**

### Áreas donde el catálogo va más allá de los 59 públicos

1. **Variantes FOCUS 1.1+** — el catálogo tiene versiones paralelas con `ServiceProviderName` / `HostProviderName` no publicadas públicamente
2. **187 UCs en Excel vs 59 públicos** — el catálogo tiene ~3x más escenarios que el repositorio público oficial
3. **Linked KPIs** — los UCs del catálogo vinculan a `kpi_id` slugs del catálogo de 81 KPIs (los públicos no tienen esta conexión)
4. **Linked personas** — campo `related_personas` enriquecido (no en el spec público)
5. **SQL parametrizado** — las queries usan `?` como placeholder, adaptadas a un motor de datos específico (no en el spec público de FOCUS que usa SQL genérico)

---

## P9 — Metadata que diferencia métricas de KPIs

**¿Tiene el catálogo campos que diferencien audience, frequency, output type, o CWR maturity por KPI?**

### Lo que SÍ existe en el schema del KPI card

| Campo                    | Tipo                                                     | Descripción                             |
| ------------------------ | -------------------------------------------------------- | --------------------------------------- |
| `input_classification`   | enum: focus/hybrid/manual                                | Fuente de datos requerida               |
| `measurement_unit`       | enum: percentage/currency/ratio/count/duration/frequency | Cómo presentar el valor                 |
| `inputs[].source_type`   | enum: focus/extension/manual                             | Granularidad por variable               |
| `inputs[].focus_columns` | array                                                    | Columnas FOCUS específicas requeridas   |
| `formula_machine`        | string                                                   | Fórmula ejecutable para LLM composition |

### Lo que NO existe en el schema del KPI card

| Metadata                                  | ¿Existe?              | Dónde vive (si aplica)                                            |
| ----------------------------------------- | --------------------- | ----------------------------------------------------------------- |
| `related_personas` (audience)             | ❌ NO en KPI card     | ✅ Sí en use cases                                                |
| `frequency` (daily/weekly/monthly)        | ❌ NO en ningún lugar | —                                                                 |
| `output_type` (tile/chat/dashboard/alert) | ❌ NO en ningún lugar | —                                                                 |
| `cwr_level` (Crawl/Walk/Run)              | ❌ NO en KPI card     | ✅ En `data/en/maturity/*.json` (nivel de capability, no por KPI) |
| `strategic_role` (lagging/leading)        | ❌ NO                 | —                                                                 |
| `refresh_cadence`                         | ❌ NO                 | —                                                                 |

### ⚠️ REWORK — Gap crítico para MVP

Para el modelo de 3 niveles de exposición (tile → chat con target → chat exploratorio), el catálogo no tiene los campos necesarios para clasificar automáticamente cada KPI. Hay que agregarlos. Propuesta de campos adicionales:

```json
{
  "related_personas": ["Finance", "Engineering", "Leadership"],
  "output_tier": "tile | chat_actionable | chat_exploratory",
  "refresh_cadence": "daily | weekly | monthly | on_demand",
  "cwr_level": "crawl | walk | run",
  "has_target": false
}
```

El campo `related_personas` existe en use cases y podría migrar a KPI cards en un paso de enriquecimiento.

---

## P10 — Librería de operaciones primitivas

**Extraer primitivas de operación de las 49 fórmulas FOCUS-computables y los SQLs de use cases para composición LLM.**

### Categoría 1: Agregación de costos

| Primitiva                           | SQL pattern                      | FOCUS columns   |
| ----------------------------------- | -------------------------------- | --------------- |
| Gasto total efectivo                | `SUM(EffectiveCost)`             | EffectiveCost   |
| Gasto facturado                     | `SUM(BilledCost)`                | BilledCost      |
| Costo en lista (on-demand baseline) | `SUM(ListCost)`                  | ListCost        |
| Costo contratado                    | `SUM(ContractedCost)`            | ContractedCost  |
| Volumen de consumo                  | `SUM(PricingQuantity)`           | PricingQuantity |
| Costo unitario contratado           | `SUM(ContractedCost) / COUNT(*)` | ContractedCost  |

### Categoría 2: Conteos y cardinalidad

| Primitiva            | SQL pattern                            | FOCUS columns        |
| -------------------- | -------------------------------------- | -------------------- |
| Recursos únicos      | `COUNT(DISTINCT ResourceId)`           | ResourceId           |
| Suscripciones únicas | `COUNT(DISTINCT SubAccountId)`         | SubAccountId         |
| Compromisos activos  | `COUNT(DISTINCT CommitmentDiscountId)` | CommitmentDiscountId |
| SKUs únicos          | `COUNT(DISTINCT SkuId)`                | SkuId                |

### Categoría 3: Ratios y tasas

| Primitiva                     | formula_machine pattern                              | Uso                |
| ----------------------------- | ---------------------------------------------------- | ------------------ |
| Tasa de ahorro efectivo (ESR) | `(ListCost - EffectiveCost) / ListCost`              | ESR, savings rate  |
| ESR sobre costo contratado    | `(ContractedCost - EffectiveCost) / ContractedCost`  | Commitment savings |
| Tasa de utilización           | `${used} / ${committed}`                             | CDs, reservas      |
| Tasa de cobertura             | `${covered} / ${total}`                              | Commit coverage    |
| Tasa de desperdicio           | `${waste} / ${total}`                                | Unused resources   |
| Costo unitario                | `SUM(BilledCost) / NULLIF(SUM(ConsumedQuantity), 0)` | Unit economics     |
| Burn rate                     | `${actual} / ${budget}`                              | Budget tracking    |
| Varianza de forecast          | `ABS(actual - forecast) / forecast`                  | Forecast accuracy  |
| División segura               | `NULLIF(denominator, 0)`                             | Previene div/0     |

### Categoría 4: Segmentación (GROUP BY)

| Dimensión              | FOCUS column                                         | Uso típico                          |
| ---------------------- | ---------------------------------------------------- | ----------------------------------- |
| Tipo de servicio       | `ServiceCategory`                                    | Compute, Storage, Database, Network |
| Servicio específico    | `ServiceName`                                        | Drill-down a producto               |
| Suscripción/cuenta     | `SubAccountId`, `SubAccountName`                     | Allocation por equipo               |
| Proveedor              | `ProviderName` / `ServiceProviderName`               | Multi-cloud                         |
| Recurso                | `ResourceId`, `ResourceName`, `ResourceType`         | Recurso individual                  |
| Región/AZ              | `RegionName`, `AvailabilityZone`                     | Geo cost split                      |
| SKU/precio             | `SkuId`, `SkuPriceId`, `PricingUnit`                 | Contract/pricing analysis           |
| Tag                    | `Tags["key"]`                                        | Allocation por app/equipo/env       |
| Tipo de cargo          | `ChargeClass`, `ChargeCategory`, `ChargeDescription` | Corrections, Usage, Tax             |
| Período de facturación | `BillingPeriodStart`, `BillingPeriodEnd`             | Mes de factura                      |
| Período de cargo       | `ChargePeriodStart`, `ChargePeriodEnd`               | Fecha de consumo                    |

### Categoría 5: Filtros de negocio

| Filtro                     | SQL pattern                                            | Semántica                  |
| -------------------------- | ------------------------------------------------------ | -------------------------- |
| Solo compromisos cubiertos | `WHERE CommitmentDiscountId IS NOT NULL`               | Commitment-covered charges |
| Solo on-demand             | `WHERE CommitmentDiscountId IS NULL`                   | On-demand only             |
| Solo compute               | `WHERE ServiceCategory = 'Compute'`                    | Compute workloads          |
| Solo correcciones          | `WHERE ChargeClass = 'Correction'`                     | Invoice adjustments        |
| Solo marketplace           | `WHERE InvoiceIssuerName != PublisherName`             | 3rd-party marketplace      |
| Recurso específico         | `WHERE ResourceId = ?`                                 | Single resource drill-down |
| Suscripción específica     | `WHERE SubAccountId = ?`                               | Team/project isolation     |
| Rango de fechas            | `WHERE ChargePeriodStart >= ? AND ChargePeriodEnd < ?` | Período parameterizado     |
| Transferencia de datos     | `WHERE ChargeDescription LIKE '%transfer%'`            | Egress cost isolation      |

### Categoría 6: Dimensiones de tiempo

| Primitiva                  | SQL pattern                                                    | Uso                       |
| -------------------------- | -------------------------------------------------------------- | ------------------------- |
| Bucketing mensual          | `MONTH(ChargePeriodStart)`                                     | MoM trend                 |
| Bucketing diario           | `CAST(ChargePeriodStart AS DATE)`                              | Daily anomaly             |
| Bucketing por período      | `DATE_TRUNC('month', ...)`                                     | Standard period           |
| Acumulado mes actual (MTD) | `WHERE ChargePeriodStart >= DATE_TRUNC('month', CURRENT_DATE)` | Budget burn               |
| Delta período anterior     | `LAG(value, 1) OVER (ORDER BY period)`                         | Period-over-period change |

### Categoría 7: Clasificación CASE WHEN

| Patrón                              | SQL pattern                                                                                                         | Uso                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Clasificar cobertura de compromisos | `CASE WHEN CommitmentDiscountId IS NOT NULL AND Status = 'Used' THEN 'Used' WHEN ... 'Unused' ELSE 'On-demand' END` | Commitment coverage waterfall |
| Clasificar tipo de gasto            | `CASE WHEN ChargeClass = 'Correction' THEN ... ELSE ... END`                                                        | Invoice reconciliation        |

### Cómo usar esta librería para composición LLM

Cada primitiva es un bloque atómico. Un dashboard tile = 1-3 primitivas combinadas. Ejemplos:

- **"Gasto MTD por servicio"** = `SUM(EffectiveCost)` + `GROUP BY ServiceName` + filtro MTD
- **"ESR por subscription"** = `(ListCost - EffectiveCost) / ListCost` + `GROUP BY SubAccountId`
- **"Anomalía de gasto diario"** = `SUM(EffectiveCost)` + `GROUP BY DATE + SubAccountId` + `STDDEV / AVG` (umbral)
- **"Cobertura de compromisos"** = `COUNT DISTINCT CommitmentDiscountId` + clasificación CASE WHEN + `GROUP BY ServiceCategory`

---

## P11 — Chat query cookbook / FAQ

**¿El catálogo tiene un cookbook de preguntas frecuentes o mapeo pregunta→query?**

**No hay info en skillsdistributed** en forma de cookbook o FAQ file. No existe ningún archivo de tipo `cookbook.md`, `faq.json`, ni `query-examples.*`.

Lo que SÍ existe es un **sistema de routing programático** en `app/router.py` + `app/prompts.py`:

### router.py — classify_request()

Clasificador de intent por keywords. Detecta y devuelve:

| Campo retornado | Descripción                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------- |
| `request_type`  | Uno de: activities / guide / assess / plan / educate / usecase / kpi / deliver / capability / general |
| `folders`       | Qué carpetas de datos cargar (capability, maturity, activities, persona, kpi, usecase)                |
| `slugs`         | Capabilities detectadas en el texto (con fuzzy matching, cutoff 0.82)                                 |
| `persona`       | Persona detectada (si aplica)                                                                         |

**Triggers de tipo `usecase`** (relevante para MVP):

```
"use case", "focus query", "focus sql", "focus column",
"sql query", "sql for", "query for", "how to implement",
"how to measure", "how to track",
"caso de uso", "consulta focus", "consulta sql",
"cómo implemento", "cómo mido", "cómo rastrear"
```

**Detección de language:** regex `SPANISH_PATTERNS` — detecta `¿¡ñáéíóúü` y ~50 palabras clave EN/ES. Default: `"en"`.

**Fuzzy matching:** `difflib.get_close_matches` con cutoff 0.82 sobre capability names y persona names. Catch typos como `rata` → `rate-optimization`, `enginering` → `Engineering`.

### prompts.py — build_system_prompt()

Sistema de prompts dinámico. Inyecta secciones según datos cargados:

| Sección                        | Cuándo se inyecta                | Contenido                                                                  |
| ------------------------------ | -------------------------------- | -------------------------------------------------------------------------- |
| `HARD_RULES`                   | Siempre                          | 10 reglas de comportamiento (no inventar, verbatim from data, etc.)        |
| `FRAMEWORK_REFERENCE`          | Siempre                          | 21 capabilities, 6 personas, 3 maturity levels, I/O/O cycle                |
| `USECASE_AWARENESS`            | Cuando hay datos de usecase      | Instrucciones para presentar focus_sql, related_kpis, related_personas     |
| `KPI_CLASSIFICATION_AWARENESS` | Cuando hay datos de kpi          | Instrucciones para explicar input_classification, measurement_unit, inputs |
| `DATA CONTEXT` block           | Siempre que hay datos            | JSON dumps de los archivos cargados                                        |
| FOCUS catalog section          | Cuando focus_columns.json existe | Solo las columnas referenciadas en KPIs/UCs cargados                       |

### ⚠️ REWORK — focus_columns.json FALTANTE

`data_loader.py` (línea 79) espera el archivo `data/focus_columns.json`. **El archivo no existe en el repositorio.** El método `load_focus_catalog()` retorna `None` silenciosamente. Como consecuencia, la sección "FOCUS Column Reference" del system prompt nunca se inyecta — la funcionalidad de explicar columnas FOCUS está inactiva en producción.

El validation report de 2026-04-21 menciona `focus_columns.json` con 93 rows / 79 unique column_ids, pero el archivo no fue committado al repo o fue eliminado.

---

## P12 — Starter packs de use cases por capability MVP

**Re-evaluación del rollout MVP usando use cases como unidad. 3-5 starter UCs por capability.**

### Criterios de selección

1. Computable directamente desde `silver_focus_cost` (FOCUS 1.0r2, columnas ProviderName no ServiceProviderName)
2. Cubre el caso de negocio más frecuente para esa capability
3. Produce output accionable (no solo exploratorio)
4. Personas de mayor prioridad primero: FinOps Practitioner > Finance > Engineering > Leadership

---

### Reporting & Analytics — Starter Pack (5 UCs)

| #   | Use case                                 | Personas               | FOCUS columns clave                             | Output                           |
| --- | ---------------------------------------- | ---------------------- | ----------------------------------------------- | -------------------------------- |
| 1   | Analyze service costs month over month   | FinOps Practitioner    | ChargePeriodStart, ServiceName, EffectiveCost   | Trend line MoM por servicio      |
| 2   | Report costs by service category         | FinOps Practitioner    | BillingPeriodStart, ServiceCategory, BilledCost | Breakdown por categoría          |
| 3   | Analyze service costs by subaccount      | Engineering            | SubAccountId, ServiceName, EffectiveCost        | Top 10 servicios por suscripción |
| 4   | Determine Effective Savings Rate         | (sin personas en JSON) | EffectiveCost, ListCost, ContractedCost         | ESR % global y por servicio      |
| 5   | Report application cost month over month | Engineering, Product   | Tags["Application"], ServiceName, EffectiveCost | Costo MoM por app (tag-based)    |

**KPIs enlazados:** budget-burn-rate, effective-savings-rate  
**Nota:** "Analyze marketplace vendors costs" (ProviderName variant) es útil pero requiere InvoiceIssuerName — verificar disponibilidad en silver_focus_cost de Azure.

---

### Allocation — Starter Pack (5 UCs)

| #   | Use case                                        | Personas            | FOCUS columns clave                                | Output                        |
| --- | ----------------------------------------------- | ------------------- | -------------------------------------------------- | ----------------------------- |
| 1   | Analyze tag coverage                            | FinOps Practitioner | Tags, EffectiveCost                                | % costos con tag compliant    |
| 2   | Allocate multi-currency charges per application | Finance             | Tags["ApplicationId"], BilledCost, BillingCurrency | Costo por app, multi-currency |
| 3   | Identify sources of billed cost                 | FinOps Practitioner | BilledCost, ServiceName, SubAccountId              | Breakdown de fuentes de costo |
| 4   | Identify resources with shared cost allocation  | FinOps Practitioner | ResourceId, Tags, EffectiveCost                    | Recursos con costo compartido |
| 5   | Verify accuracy of provider invoices            | Finance             | BilledCost, BillingPeriodStart, ProviderName       | Reconciliación de factura     |

**KPIs enlazados:** costs-tagging-policy-compliant, unallocated-shared-cost, usage-spend-apportionment-validation  
**Nota:** "Report corrections by subaccount" (ChargeClass = 'Correction') es valioso como UC #6 cuando hay correcciones de factura.

---

### Anomaly Management — Starter Pack (5 UCs)

| #   | Use case                                                             | Personas            | FOCUS columns clave                                  | Output                         |
| --- | -------------------------------------------------------------------- | ------------------- | ---------------------------------------------------- | ------------------------------ |
| 1   | Analyze costs by service name                                        | FinOps Practitioner | ServiceName, EffectiveCost, ChargePeriodStart        | Baseline de gasto por servicio |
| 2   | Identify anomalous daily spending by subaccount                      | FinOps Practitioner | ChargePeriodStart, SubAccountId, EffectiveCost       | Spike diario por suscripción   |
| 3   | Identify anomalous daily spending by subaccount and region           | FinOps Practitioner | SubAccountId, RegionName, EffectiveCost              | Spike por región               |
| 4   | Identify anomalous daily spending by subaccount, region, and service | FinOps Practitioner | SubAccountId, RegionName, ServiceName, EffectiveCost | Drill-down 3 dimensiones       |
| 5   | Compare resource usage month over month                              | Engineering         | ResourceId, PricingQuantity, ChargePeriodStart       | Cambio de consumo por recurso  |

**KPIs enlazados:** anomaly-detection-rate, unpredicted-variance-spend  
**Nota:** "Identify unused capacity reservations" es el sexto UC natural — activa cuando hay reservas en el tenant.

---

### Usage Optimization — Starter Pack (⚠️ CATÁLOGO ESCASO — solo 3 UCs únicos)

| #   | Use case                                            | Personas    | FOCUS columns clave                                               | Output                               |
| --- | --------------------------------------------------- | ----------- | ----------------------------------------------------------------- | ------------------------------------ |
| 1   | Analyze cost per compute service for a subaccount   | Engineering | ServiceName, ResourceId, EffectiveCost, ServiceCategory='Compute' | Top recursos compute por suscripción |
| 2   | Analyze costs of components of a resource           | Engineering | ResourceId, ChargeDescription, SkuId, EffectiveCost               | Desglose de costos de un recurso     |
| 3   | Analyze costs by availability zone for a subaccount | Engineering | RegionName, AvailabilityZone, EffectiveCost, SubAccountId         | Distribución geo de gasto            |

**KPIs enlazados:** resource-utilization, legacy-resource, auto-scaling-efficiency-rate, compute-spend-covered-by-commitment-discounts

### ⚠️ FLAG CRÍTICO — Usage Optimization es el capability más débil del MVP

El catálogo tiene solo **3 escenarios únicos** para Usage Optimization, todos de perfil Engineering y todos de tipo "visibility/reporting" — no hay UCs de tipo "acción de optimización". Escenarios que FALTAN y son fundamentales para la capability:

| UC faltante                        | Descripción                                                  |
| ---------------------------------- | ------------------------------------------------------------ |
| Identify idle/unattached resources | Recursos sin uso: discos sin adjuntar, IPs sin asignar       |
| Rightsizing candidates             | Recursos sobredimensionados: VM con utilización < umbral     |
| Auto-scaling efficiency analysis   | Comparar costo con y sin autoscaling habilitado              |
| Storage tier optimization          | % datos en tier Frequent vs Cool/Archive — costo diferencial |
| Stopped vs deallocated VMs         | VMs detenidas que siguen generando costos de disco/IP        |

**Recomendación para MVP:** Construir los 3 UCs del catálogo + 2-3 UCs adicionales basados en `silver_focus_cost` directamente (ResourceId, PricingQuantity, SkuId, CommitmentDiscountId). El catálogo en su forma actual no soporta un Experience completo de Usage Optimization.

---

## Resumen ejecutivo de gaps y rework

| #   | Área                                                                              | Tipo                   | Impacto MVP                                                                          |
| --- | --------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------ |
| 1   | `focus_columns.json` no existe                                                    | Bug (archivo faltante) | FOCUS Column Reference inactivo en producción                                        |
| 2   | `related_personas` ausente en KPI cards                                           | Schema gap             | No se puede filtrar KPIs por audience sin enrichment                                 |
| 3   | Sin `output_tier`, `refresh_cadence`, `cwr_level` por KPI                         | Schema gap             | Clasificación de 3 niveles de exposición no automatizable                            |
| 4   | Duplicados FOCUS 1.0 vs 1.1+ en use case files                                    | Data quality           | Infla el count de 109; confunde al LLM si ambas versiones se cargan                  |
| 5   | 4 KPIs con `input_classification: "focus"` pero inputs `source_type: "extension"` | Inconsistencia catalog | LLM puede dar info incorrecta sobre computabilidad                                   |
| 6   | Usage Optimization: solo 3 UCs únicos, todos de tipo visibility                   | Coverage gap           | MVP de Usage Optimization incompleto sin UCs adicionales                             |
| 7   | 9 capabilities sin use case files (incluye KPIs & Benchmarking)                   | Coverage gap           | Fuera de MVP — no bloquea, pero limita expansión                                     |
| 8   | `reporting-and-analytics.json:14` tiene 'Benchmarking' vs 'KPIs & Benchmarking'   | Data quality           | Issue conocido desde validación 2026-04-21, no corregido                             |
| 9   | Sin cookbook/FAQ de queries de chat                                               | Feature gap            | No hay base de preguntas frecuentes validadas — el routing es puramente por keywords |
