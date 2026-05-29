# Análisis del Catálogo KPI — Herramienta FinOps

**Fecha:** 2026-04-30  
**Contexto:** Brainstorm de producto para herramienta FinOps con silver_focus_cost (FOCUS 1.0r2, Azure Cost Management, Microsoft Fabric multi-tenant)

---

## Nota previa: conteo del catálogo

Leídos los 21 archivos `data/en/kpi/*.json`. El conteo de `kpi_id` únicos es **81**, no 74. La discrepancia probable es que KPIs fueron añadidos desde la última vez que se contó. El Excel fuente (`data/source/kpiusecasefocuskpi.xlsx`) podría tener el número canónico, pero el análisis usa los JSON en producción.

---

## P1 — Computabilidad desde `silver_focus_cost`

El catálogo tiene un campo `input_classification` explícito: `"focus"`, `"hybrid"`, `"manual"`. También hay `"extension"` en algunos `source_type` de inputs individuales que contradicen el classification header. Las inconsistencias están marcadas.

### Computable directo desde FOCUS (~49 KPIs)

| kpi_id                                        | Nombre                            | FOCUS columns usadas                |
| --------------------------------------------- | --------------------------------- | ----------------------------------- |
| unallocated-shared-cost                       | % Costos compartidos no asignados | EffectiveCost                       |
| costs-tagging-policy-compliant                | % Costos con tag compliant        | EffectiveCost                       |
| costs-untagged-resources                      | % Costos sin tags                 | EffectiveCost                       |
| costs-unallocated-resources                   | % Costos no asignados             | EffectiveCost                       |
| usage-spend-apportionment-validation          | Validación prorrateo por uso      | EffectiveCost                       |
| fixed-apportionment-validation                | Validación prorrateo fijo         | EffectiveCost                       |
| allocation-accuracy-index-aai                 | Índice precisión de asignación    | EffectiveCost                       |
| unpredicted-variance-spend                    | Varianza impredecible de gasto    | EffectiveCost                       |
| anomaly-detected-cost-avoidance               | Evitación de costos por anomalía  | EffectiveCost                       |
| anomaly-detection-rate                        | Tasa de detección de anomalías    | EffectiveCost                       |
| effective-scan-efficiency                     | Eficiencia de escaneo             | UsageQuantity                       |
| computational-waste                           | Desperdicio computacional         | UsageQuantity / EffectiveCost       |
| redundant-application-coverage-percent        | % gasto en apps redundantes       | EffectiveCost                       |
| variance-budgeted-vs-forecasted-spend         | Varianza budget vs forecast       | EffectiveCost                       |
| variance-budgeted-vs-actual-spend             | Varianza budget vs real           | EffectiveCost                       |
| forecast-drift-rate                           | Tasa de drift del forecast        | EffectiveCost                       |
| forecast-accuracy-rate-spend                  | Precisión forecast (gasto)        | EffectiveCost                       |
| forecast-accuracy-rate-usage                  | Precisión forecast (uso)          | UsageQuantity                       |
| consumption-versus-commitment                 | Consumo vs compromiso             | EffectiveCost, CommitmentDiscountId |
| commitment-discount-waste                     | % descuentos no usados            | CommitmentDiscountId, EffectiveCost |
| effective-savings-rate                        | Tasa efectiva de ahorro           | EffectiveCost, ListCost             |
| commitment-utilization-score                  | Score utilización compromisos     | CommitmentDiscountId, EffectiveCost |
| compute-spend-covered-by-commitment-discounts | % compute cubierto por CDs        | EffectiveCost, CommitmentDiscountId |
| storage-decay-ratio                           | Ratio decay de storage            | UsageQuantity, ServiceCategory      |
| cost-optimization-index-coin                  | COIN score                        | EffectiveCost                       |
| resource-utilization                          | % Utilización de recursos         | UsageQuantity                       |
| unused-resources                              | % Recursos no utilizados          | PricingQuantity, ServiceCategory    |
| legacy-resource                               | % Recursos legacy                 | ResourceType                        |
| auto-scaling-efficiency-rate                  | Eficiencia autoscaling            | EffectiveCost                       |
| token-consumption-metrics                     | Costo por token                   | EffectiveCost, UsageQuantity        |
| cost-per-inference                            | Costo por inferencia              | EffectiveCost, UsageQuantity        |
| cost-per-api-call                             | Costo por API call                | EffectiveCost, UsageQuantity        |
| resource-utilization-efficiency               | Eficiencia GPU/TPU                | UsageQuantity                       |
| license-utilisation-rate                      | Tasa utilización licencias        | UsageQuantity                       |
| feature-adoption-rate                         | Tasa adopción de features         | UsageQuantity                       |
| saas-unit-cost                                | Costo unitario SaaS               | EffectiveCost, UsageQuantity        |
| unified-cost-usage-visibility                 | % fuentes de costo integradas     | ServiceName, ServiceCategory        |
| normalized-queryable-data-within-repository   | % datos normalizados              | EffectiveCost                       |
| it-lifecycle-waste-efficiency                 | Eficiencia ciclo vida IT          | EffectiveCost                       |
| cpi-cost-performance-indicator                | CPI (valor vs costo)              | EffectiveCost                       |
| migration-cost-savings                        | Ahorro por migración              | EffectiveCost                       |
| general-ledger-recharge-rate                  | Tasa recarga GL                   | EffectiveCost                       |
| general-ledger-recharge-rate-per-cost         | Tasa recarga GL por CC            | EffectiveCost, SubAccountId         |
| cost-ownership-per-workload                   | TCO por workload                  | EffectiveCost                       |
| saas-optimization-roi\*                       | ROI optimización SaaS             | EffectiveCost                       |

> \*Nota: `cost-ownership-per-workload` y `saas-optimization-roi` están clasificados como `focus`/`hybrid` pero la fórmula incluye labor/implementation costs — inconsistencia del catálogo.

**KPIs con clasificación "focus" pero inputs de tipo `extension` (inconsistencia del catálogo):**

| kpi_id                        | Input extension faltante          |
| ----------------------------- | --------------------------------- |
| budget-burn-rate              | Período de tiempo (no en FOCUS)   |
| hourly-cost-per-cpu-core      | Número de CPU cores               |
| cost-per-gigabytes-stored     | GB almacenados                    |
| power-schedule-adherence-rate | Horas scheduled (sistema externo) |

---

### Computable con datos adicionales (~26 KPIs)

| kpi_id                                         | Datos adicionales requeridos               |
| ---------------------------------------------- | ------------------------------------------ |
| spend-recurring-revenue                        | MRR/ARR (finance system)                   |
| value-ai-initiatives                           | Business benefits estimados                |
| training-cost-efficiency                       | Métricas de performance del modelo         |
| efficiency-performance-roi                     | Performance gains (monitoring)             |
| saas-optimization-roi                          | Implementation cost (manual)               |
| data-value-density                             | Business value index (finance)             |
| data-center-management-efficiency              | FTEs × hourly rate (RRHH)                  |
| effective-average-compute-cost-per-core        | Core count (monitoring)                    |
| first-prompt                                   | Fecha inicio proyecto (project mgmt)       |
| achieve-business-value                         | Business value + alternative cost (manual) |
| active-to-provisioned-user-ratio               | Provisioned users (identity system)        |
| number-monthly-active-users-mau-cost           | Logs de acceso al portal                   |
| carbon-per-unit-spend                          | CO2e data (CSP emissions API)              |
| carbon-budget-burn-rate                        | Carbon budget asignado                     |
| carbon-waste-carbon-efficiency                 | Rightsized emission estimates              |
| carbon-per-unit-service-sku                    | CO2e por SKU                               |
| carbon-per-storage-category                    | CO2e por GB                                |
| carbon-per-compute-category                    | CO2e por hora compute                      |
| carbon-efficient-locations                     | Renewable % por región                     |
| carbon-tagging-policy-compliant                | CO2e + tagging data                        |
| carbon-untagged-resources                      | CO2e data                                  |
| forecast-present-actual-rate-carbon            | CO2e forecast + actual                     |
| percent-storage-frequent-access-tier           | GB por tier (parcial en FOCUS)             |
| optimizing-electricity-pue-wue-between-regions | Facility power data                        |
| data-center-power-usage-effectiveness          | Facility power data                        |
| forecast-accuracy-rate-carbon-emissions        | CO2e forecast                              |

---

### No computable desde FOCUS solo (~6 KPIs)

| kpi_id                                      | Razón                           |
| ------------------------------------------- | ------------------------------- |
| etl-processing                              | Metadata del sistema ETL        |
| count-finops-learning-opportunities-offered | Manual, sistema de capacitación |
| finops-personas-who-have-completed-training | Sistema de LMS                  |
| anomaly-detected-carbon-avoidance           | Proyección manual de días       |
| data-center-power-usage-effectiveness       | Facility sensors (on-premise)   |
| frequency-data-updates                      | Timestamp ETL, no en FOCUS      |

---

## P2 — Targets / umbrales out-of-the-box

**Hallazgo directo del catálogo: ningún KPI tiene un campo `target` o `threshold` en el JSON.**

El schema de los KPI cards es: `name`, `description`, `formula`, `example`, `related_capabilities`, `kpi_id`, `input_classification`, `measurement_unit`, `inputs`, `formula_machine`. No hay `target`, `benchmark`, ni `threshold`.

Sin embargo, algunos KPIs tienen umbrales **implícitos en la descripción**:

| kpi_id                                | Umbral implícito mencionado           |
| ------------------------------------- | ------------------------------------- |
| commitment-utilization-score          | "cerca de 100% indica perfecto"       |
| effective-savings-rate                | Dirección: mayor es mejor             |
| budget-burn-rate                      | "éxito = alineado al plan"            |
| forecast-accuracy-rate-spend          | Cada org define su varianza aceptable |
| variance-budgeted-vs-actual-spend     | Cada org define su varianza aceptable |
| data-center-power-usage-effectiveness | "más cerca de 1.0 = mejor"            |
| allocation-accuracy-index-aai         | Dirección: mayor es mejor             |

**Implicación para el producto:** todos los KPIs son "tile con onboarding requerido" para el target/threshold. No hay ninguno que sea out-of-the-box con benchmark preestablecido. Oportunidad: ofrecer benchmarks de industria (State of FinOps data) como target sugerido en el onboarding, separado del catálogo.

---

## P3 — Mapeo vs 21 FinOps Foundation Capabilities

| Capability                        | Dominio    | KPI cards en archivo | Cobertura                  |
| --------------------------------- | ---------- | -------------------- | -------------------------- |
| Reporting & Analytics             | Understand | 26                   | ✅ Rica                    |
| Usage Optimization                | Optimize   | 24                   | ✅ Rica                    |
| Unit Economics                    | Quantify   | 21                   | ✅ Rica                    |
| Sustainability                    | Optimize   | 20                   | ✅ Rica                    |
| Data Ingestion                    | Understand | 16                   | ✅ Rica                    |
| Rate Optimization                 | Optimize   | 12                   | ✅ Rica                    |
| Intersecting Disciplines          | Manage     | 9                    | ✅ Buena (mayoría carbono) |
| Allocation                        | Understand | 9                    | ✅ Buena                   |
| Licensing & SaaS                  | Optimize   | 8                    | ✅ Buena                   |
| Forecasting                       | Quantify   | 6                    | ✅ Adecuada                |
| Anomaly Management                | Understand | 5                    | ✅ Adecuada                |
| Budgeting                         | Quantify   | 4                    | ✅ Adecuada                |
| Planning & Estimating             | Quantify   | 3                    | ⚠️ Mínima                  |
| Invoicing & Chargeback            | Manage     | 2                    | ⚠️ Pobre                   |
| KPIs & Benchmarking               | Quantify   | 2                    | ⚠️ Pobre                   |
| FinOps Education & Enablement     | Manage     | 2                    | ⚠️ Pobre                   |
| Architecting & Workload Placement | Optimize   | 2                    | ⚠️ Pobre                   |
| Executive Strategy Alignment      | Manage     | **0**                | ❌ Vacía                   |
| FinOps Assessment                 | Manage     | **0**                | ❌ Vacía                   |
| Governance, Policy & Risk         | Manage     | **0**                | ❌ Vacía                   |
| Automation Tools & Services       | Manage     | **0**                | ❌ Vacía                   |

**Para el rollout:** las 4 capabilities vacías y las 4 pobres son donde el catálogo tiene deuda de contenido. Las 4 vacías son todas del dominio "Manage the FinOps Practice" — tienen sentido: son capabilities más de proceso/cultura que de métricas computables. No generan dashboard tiles; van a narrativa y chat.

---

## P4 — KPIs que son métricas de soporte, no estratégicas

KPIs etiquetados como tal en el catálogo pero que son mejores candidatos para chat/exploración que para dashboard tile:

| kpi_id                                         | Razón para relegar a chat                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| etl-processing                                 | Métrica operacional de infraestructura, no de negocio                    |
| frequency-data-updates                         | Telemetría del pipeline, no KPI de negocio                               |
| cost-visibility-delay                          | Telemetría del pipeline, no KPI de negocio                               |
| usage-spend-apportionment-validation           | Validación técnica de método, no outcome                                 |
| fixed-apportionment-validation                 | Validación técnica de método, no outcome                                 |
| normalized-queryable-data-within-repository    | Salud del data warehouse, no outcome de FinOps                           |
| count-finops-learning-opportunities-offered    | Proceso interno de enablement                                            |
| finops-personas-who-have-completed-training    | Proceso interno, no outcome financiero                                   |
| number-monthly-active-users-mau-cost           | KPI del propio portal FinOps, no de la organización                      |
| anomaly-detected-carbon-avoidance              | Output de proceso puntual, no tendencia                                  |
| anomaly-detected-cost-avoidance                | Output de proceso puntual, no tendencia                                  |
| carbon-per-unit-service-sku                    | Granularidad exploratoria, no estratégica                                |
| carbon-per-storage-category                    | Granularidad exploratoria, no estratégica                                |
| carbon-per-compute-category                    | Granularidad exploratoria, no estratégica                                |
| first-prompt                                   | AI project management metric, muy específica                             |
| migration-cost-savings                         | One-time, no tendencia continua                                          |
| general-ledger-recharge-rate-per-cost          | Muy operacional contable, no ejecutivo                                   |
| data-center-power-usage-effectiveness          | Solo relevante on-premise; redundante con optimizing-electricity-pue-wue |
| optimizing-electricity-pue-wue-between-regions | Solo relevante on-premise                                                |
| forecast-accuracy-rate-carbon-emissions        | Duplica `forecast-present-actual-rate-carbon`                            |

**Candidatos a dashboard tile estratégico (los que SÍ tienen valor ejecutivo directo):**

`effective-savings-rate`, `commitment-utilization-score`, `variance-budgeted-vs-actual-spend`, `unallocated-shared-cost`, `spend-recurring-revenue`, `cost-optimization-index-coin`, `anomaly-detection-rate`, `allocation-accuracy-index-aai`, `forecast-accuracy-rate-spend`, `resource-utilization`

---

## P5 — Subset para librería de AI-assisted dashboards

Criterios: fórmula explícita y no ambigua, clasificación `focus`, `measurement_unit` claro, sin dependencias externas. Un LLM puede instanciar la query sin alucinar columnas.

### Tier A — Building blocks ideales para LLM (18 KPIs)

| kpi_id                                        | Fórmula                                             | Columnas FOCUS                      | Unidad |
| --------------------------------------------- | --------------------------------------------------- | ----------------------------------- | ------ |
| unallocated-shared-cost                       | SUM(unallocated EffectiveCost) / SUM(EffectiveCost) | EffectiveCost                       | %      |
| costs-untagged-resources                      | SUM(untagged EffectiveCost) / SUM(EffectiveCost)    | EffectiveCost                       | %      |
| costs-tagging-policy-compliant                | SUM(compliant EffectiveCost) / SUM(EffectiveCost)   | EffectiveCost                       | %      |
| variance-budgeted-vs-actual-spend             | (Budget - Actual) / Budget                          | EffectiveCost                       | %      |
| forecast-accuracy-rate-spend                  | (Forecast - Actual) / Forecast                      | EffectiveCost                       | %      |
| effective-savings-rate                        | 1 - (Actual / OnDemand)                             | EffectiveCost, ListCost             | %      |
| commitment-discount-waste                     | Unused CD / Total CD                                | CommitmentDiscountId, EffectiveCost | %      |
| commitment-utilization-score                  | Used / Total Commitment × 100                       | CommitmentDiscountId, EffectiveCost | %      |
| allocation-accuracy-index-aai                 | Directly attributed / Total × 100                   | EffectiveCost                       | %      |
| anomaly-detection-rate                        | Anomaly cost / Total cost                           | EffectiveCost                       | %      |
| cost-optimization-index-coin                  | [1 - (Savings opportunity / Total)] × 100           | EffectiveCost                       | %      |
| resource-utilization                          | Consumed / Allocated                                | UsageQuantity                       | %      |
| unused-resources                              | Unattached / Total                                  | PricingQuantity                     | %      |
| auto-scaling-efficiency-rate                  | Max capacity cost / Autoscaling cost                | EffectiveCost                       | %      |
| token-consumption-metrics                     | Total Cost / Total Tokens                           | EffectiveCost, UsageQuantity        | ratio  |
| cost-per-inference                            | Total Inference Cost / Requests                     | EffectiveCost, UsageQuantity        | ratio  |
| cost-per-api-call                             | Total API Cost / API Calls                          | EffectiveCost, UsageQuantity        | ratio  |
| compute-spend-covered-by-commitment-discounts | Effective compute / On-demand compute               | EffectiveCost, CommitmentDiscountId | %      |

### Tier B — Usables pero requieren clarificación (el LLM debe pedir contexto)

| kpi_id                       | Ambigüedad a resolver                                  |
| ---------------------------- | ------------------------------------------------------ |
| storage-decay-ratio          | Necesita definir ventana de inactividad (default: 90d) |
| legacy-resource              | Necesita definición de "legacy" por CSP                |
| forecast-accuracy-rate-usage | Requiere especificar ServiceCategory / SKU             |
| saas-unit-cost               | Requiere definir "unit of consumption"                 |
| computational-waste          | Requiere categorizar jobs por status                   |

---

## P6 — Áreas del catálogo más allá de los FOCUS use cases públicos

Los 59 FOCUS use cases estándar cubren: cost allocation, commitment discounts, savings analysis, spend por dimensión (service, region, account), y uso básico.

| Área                                | KPIs en catálogo                                                                                                                                         | Qué falta en FOCUS                                                                                | Fuente adicional necesaria                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **SaaS / Licensing**                | license-utilisation-rate, feature-adoption-rate, active-to-provisioned-user-ratio, consumption-versus-commitment, redundant-application-coverage-percent | FOCUS no tiene datos de licencias SaaS, usuarios asignados, features                              | APIs del proveedor SaaS (Okta, Salesforce, M365, etc.)     |
| **Sustainability / Carbon**         | 14 KPIs de carbono                                                                                                                                       | FOCUS Carbon Footprint spec existe pero rara vez implementada; no hay CO2e en Azure FOCUS exports | Azure Emissions Impact Dashboard o Carbon Intelligence API |
| **AI/ML unit economics**            | token-consumption-metrics, cost-per-inference, training-cost-efficiency, resource-utilization-efficiency                                                 | FOCUS no tiene campos para tokens, inferences, model performance                                  | Logs de Azure OpenAI / Azure AI Foundry + JOIN a silver    |
| **Data platform efficiency**        | effective-scan-efficiency, computational-waste, storage-decay-ratio, pipeline-jobs-waste                                                                 | FOCUS no tiene query scan metrics, job status, access patterns                                    | Azure Monitor / Fabric Capacity Metrics API                |
| **Business value / Unit economics** | spend-recurring-revenue, value-ai-initiatives, data-value-density, cpi-cost-performance-indicator                                                        | FOCUS no tiene revenue ni business value                                                          | Finance system (Dynamics 365, etc.)                        |
| **GL reconciliation**               | general-ledger-recharge-rate, general-ledger-recharge-rate-per-cost                                                                                      | FOCUS no tiene datos del libro mayor                                                              | ERP / Finance system                                       |
| **On-premise / Hybrid**             | data-center-power-usage-effectiveness, data-center-management-efficiency                                                                                 | FOCUS es CSP-centric; on-premise no tiene cobertura                                               | Infraestructura propia del cliente                         |
| **Budgets**                         | variance-budgeted-vs-actual-spend, budget-burn-rate                                                                                                      | FOCUS no contiene datos de presupuesto — solo el gasto actual                                     | Azure Cost Management Budgets API                          |
| **People / Process FinOps**         | finops-personas-who-have-completed-training, count-finops-learning-opportunities-offered                                                                 | Fuera de scope de FOCUS completamente                                                             | LMS, RRHH                                                  |

**Takeaway:** para un producto puramente anclado en `silver_focus_cost`, los ~49 KPIs "focus" son el núcleo viable hoy. Las áreas de SaaS, carbono, AI y data platform son expansiones que requieren fuentes adicionales — lo que define el roadmap de conectores más allá del Azure Cost Management export.

---

## Resumen ejecutivo

| Dimensión                                         | Hallazgo                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------- |
| KPIs únicos reales                                | **81** (no 74)                                                                  |
| Computables desde silver_focus_cost               | **~49**                                                                         |
| Targets out-of-the-box del catálogo               | **0** — todos requieren onboarding                                              |
| Capabilities con 0 KPIs                           | **4** (Executive Strategy Alignment, FinOps Assessment, Governance, Automation) |
| KPIs mejores en chat que en dashboard             | **~20**                                                                         |
| Building blocks ideales para AI-assisted (Tier A) | **18**                                                                          |
| Áreas que requieren fuentes más allá de FOCUS     | **9** áreas identificadas                                                       |

**Prioridad de rollout sugerida por cobertura del catálogo:**

1. Allocation + Anomaly Management + Rate Optimization + Reporting & Analytics → MVP (bien cubiertos + todo FOCUS)
2. Forecasting + Budgeting + Unit Economics → Sprint 2
3. Licensing & SaaS + Sustainability → Sprint 3 (requieren conectores externos)
4. Capabilities vacías → no generar tiles; cubrir con finops-advisor narrativo
