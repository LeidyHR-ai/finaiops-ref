# Estado actual — FinAiOps

> **Para Claude (futuros yo):** ESTE ES EL ÚNICO DOC DE ESTADO. Léelo primero antes de cualquier pregunta sobre infra, workspaces, secretos, data layer, scope o features. Los docs viejos `DEPLOY_NOTES.md` y `data-context-for-frontend.md` fueron eliminados (2026-05-15). Si algo de aquí ya no coincide con la realidad, actualiza este archivo en el mismo commit.

> **Para Juan:** Este doc es la fotografía de hoy. Si cambia algo (cutover, rename, deploy, decisión de scope), pídele a Claude que lo actualice — esa es la regla.

**Última actualización:** 2026-05-15 (tarde)

---

## En una página: qué es, cómo vamos, qué sigue

**Qué es.** FinAiOps es una webapp FinOps que lee costos de Azure desde Microsoft Fabric (formato FOCUS 1.0r2 estricto, 43 columnas) y los presenta en 5 features: Overview, Spending, Trends, Anomalies, Tag Quality, Explorer y Chat AI. Single-tenant, mono-cliente (TI724), Fase 0 / MVP.

**Cómo vamos.** Live en producción desde el cutover del 2026-05-11 (workspace `ws-finaiops-prod` + `kv-finaiops-prod`). Explorer v1 mergeado el 2026-05-12. FOCUS 1.0r2 estricto garantizado en silver desde el commit `13973e6` del repo paralelo `~/FOCUS/`. Sin staging — push a `main` = producción visible en ~4-5 min.

**Qué sigue.** Sin P0/P1 críticos activos. La deuda restante es polish (P3) y el upgrade FOCUS 1.2 (Future).

_(En 2026-05-15 cerraron los dos P0 anteriores: bump de GitHub Actions para Node 24 — commit `d38afdc`, deploy verde en 4m02s — y validación del schema real de silver — herramienta nueva en `apps/web/scripts/verify-silver-schema.ts`. El supuesto "drift" de `apps/web/src/lib/anthropic/prompts/schema.ts` resultó ser un mal diagnóstico: el chat NO genera SQL roto.)_

**Scope MVP confirmado** (decisiones de producto, ver `docs/sessions/2026-04-30-catalogo-kpi-analisis-finops-tool*.md`):

- 4 capabilities FinOps: **Reporting & Analytics, Usage Optimization, Allocation, Anomaly Management**.
- Sustainability **OUT** del MVP (roadmap futuro).
- 49 de los 81 KPIs del catálogo son computables directo desde FOCUS hoy.
- Modelo: `metric` (computable desde silver) ≠ `KPI` (metric + target + relevancia estratégica).

---

## El producto que opera

- **Nombre interno:** FinAIOps (también escrito FinAiOps).
- **Marca comercial pausada:** Numerario (rebrand pendiente — no operar en su nombre todavía).
- **Repo:** `~/FinAiOps` → `github.com/juanpper1984/finaiops`, rama `main`.
- **URL de producción:** https://finaiops-web.agreeablemoss-dd0b8e8c.eastus2.azurecontainerapps.io
- **Deploy:** push a `main` → workflow `Deploy` → Azure Container Apps (~4-5 min).
- **Sin entorno de staging.** Push a main = producción visible.

---

## Capa de datos (Fabric)

| Recurso                    | Valor actual                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| Workspace Fabric           | **`ws-finaiops-prod`** (id `1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12`)                                    |
| Lakehouse                  | `lh_focus_data` (id `aeb24030-b117-42e0-aac6-d08b07cf63ac`)                                           |
| SQL Endpoint               | `p3ujib3glrcuvkb5nr3vvcjxqu-txfmggxo6ruuvk2ghjivxjt2ci.datawarehouse.fabric.microsoft.com`            |
| Pipeline FOCUS que escribe | `dp_post_hub` (id `687115d7-0241-4bb9-9a20-b7cb619c4fe4`), daily 06:00 UTC                            |
| Service Principal lector   | `sp_kpi_reader_test` (clientId `e8aeabf7-b60c-4816-b190-61de876d2857`), rol Viewer sobre el workspace |
| Tenant                     | `0794e87e-5c66-4a45-a83d-6c775a893785`                                                                |

**Versión FOCUS:** 1.0r2 base + extensiones. Realidad medida 2026-05-15 con `apps/web/scripts/verify-silver-schema.ts`:

- **104 columnas totales** en `silver_focus_cost`.
- **44 / 45 FOCUS 1.0r2 standard** presentes. La única "faltante" es `Tags` (MapType, no es queryable desde T-SQL; vive como tabla aparte: `monthly_spend_by_tag` con `tag_key` + `tag_value`).
- **8 columnas FOCUS post-1.0r2 (1.2):** `InvoiceId`, `PricingCurrency`, `PublisherType`, `MarketplacePublisher`, `MarketplaceOffer`, `CapacityReservationId`, `CapacityReservationStatus`, `ChargeSubcategory`. Existen en silver porque Azure CM ya las exporta — `schema.ts` del chat las refleja (no es "drift", es la realidad).
- **52 extensiones Azure (`x_*`)**: `x_ResourceGroupName` (única expuesta en Explorer hoy), `x_AccountId`, `x_BillingProfile*`, `x_CostCenter`, `x_Sku*` (~13 cols), `x_*InUsd` (4 cols normalizados a USD), etc.

Re-correr el script tras cualquier deploy del pipeline `~/FOCUS/` para detectar deriva.

**Extensiones Azure expuestas (política, actualizada 2026-05-15):** 14 columnas `x_*` en el filtro del Explorer. Criterio de inclusión: dimensiones categóricas útiles para FinOps en Azure. Se excluyen métricas (números — van en queries, no en filtros) y campos CSP/Reseller (siempre null en TI724).

| Columna                    | Justificación                                                                                  |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `x_ResourceGroupName`      | RG vive embebido en `ResourceId`; columna discreta evita parseo de path ARM (commit `b2e1a58`) |
| `x_ResourceType`           | Granularidad por tipo de recurso (VM, Disk, Storage Account…) más fina que `ServiceName`       |
| `x_BillingAccountName`     | Identidad de billing account cuando hay más de uno                                             |
| `x_BillingProfileName`     | Sub-nivel del billing account (Azure enterprise tenants)                                       |
| `x_InvoiceSectionName`     | Sub-nivel del billing profile                                                                  |
| `x_AccountName`            | Identidad de account-level dentro de la jerarquía Azure                                        |
| `x_AccountOwnerId`         | Owner de la subscription / account                                                             |
| `x_CostCenter`             | Chargeback interno — útil cuando Fase 1 introduzca allocation                                  |
| `x_CostAllocationRuleName` | Identifica la regla que distribuyó un costo compartido                                         |
| `x_SkuMeterCategory`       | Categoría de meter (Compute, Storage, Network) granular                                        |
| `x_SkuTier`                | Tier del SKU (Basic / Standard / Premium)                                                      |
| `x_SkuServiceFamily`       | Familia de servicios bajo un mismo SKU                                                         |
| `x_SkuRegion`              | Región del SKU (distinto de `RegionId` cuando el SKU es regional)                              |
| `x_PublisherCategory`      | Microsoft 1st-party vs Marketplace (ISV)                                                       |

**Quedan excluidas** (existen en silver pero no se exponen):

- Métricas numéricas: `x_BilledCostInUsd`, `x_EffectiveCostInUsd`, `x_ListCostInUsd`, `x_ContractedCostInUsd`, `x_BilledUnitPrice`, `x_EffectiveUnitPrice`, `x_BillingExchangeRate`, `x_PricingBlockSize`, `x_PartnerCreditApplied`, `x_PartnerCreditRate`.
- CSP/Reseller (siempre null para TI724): `x_CustomerId`, `x_CustomerName`, `x_ResellerId`, `x_ResellerName`.
- IDs cuyo Name ya cubre la dimensión: `x_BillingAccountId`, `x_BillingProfileId`, `x_InvoiceSectionId`, `x_AccountId`, `x_InvoiceId`, `x_InvoiceIssuerId`, `x_PublisherId`.
- Detalle SKU granular (mejor consultable dentro de un drill-down, no como filtro): `x_SkuDescription`, `x_SkuDetails`, `x_SkuIsCreditEligible`, `x_SkuMeterId`, `x_SkuMeterName`, `x_SkuMeterSubcategory`, `x_SkuOfferId`, `x_SkuOrderId`, `x_SkuOrderName`, `x_SkuPartNumber`, `x_SkuTerm`.
- Otras (`x_ServicePeriodStart/End`, `x_PricingCurrency`, `x_PricingSubcategory`, `x_PricingUnitDescription`): valor marginal hoy.

Las 8 columnas FOCUS post-1.0r2 (`InvoiceId`, `PublisherType`, `PricingCurrency`, `MarketplacePublisher`, `MarketplaceOffer`, `CapacityReservationId`, `CapacityReservationStatus`, `ChargeSubcategory`) **permanecen en `FORBIDDEN_COLUMNS`** del Explorer hasta el upgrade a FOCUS 1.2.

---

## Secretos

| Recurso                  | Valor actual                                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Key Vault de la app      | **`kv-finaiops-prod`** (en `rg-finaiops-prod`)                                                                                                 |
| Env vars Container App   | `KV_FINAIOPS_URI=KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net`                                                                       |
| Secrets dentro del vault | `fabric-creds-test`, `anthropic-api-key`, `finaiops-postgres-connection-string`, `finaiops-nextauth-secret`, `finaiops-azure-ad-client-secret` |

**NO usar** `kv-kpi-platform` (legacy del producto descontinuado). Hubo un cutover el 2026-05-11.

---

## Infra Azure

| Recurso              | Nombre                                                        | RG               | Region       |
| -------------------- | ------------------------------------------------------------- | ---------------- | ------------ |
| Resource Group       | `rg-finaiops-prod`                                            | —                | eastus2      |
| Container App        | `finaiops-web`                                                | rg-finaiops-prod | eastus2      |
| Container Registry   | `finaiopsacr`                                                 | rg-finaiops-prod | eastus2      |
| Postgres Flex Server | `finaiops-pg` (DB `finaiops`, v16)                            | rg-finaiops-prod | eastus2      |
| App Insights         | `finaiops-ai`                                                 | rg-finaiops-prod | eastus2      |
| Log Analytics        | `finaiops-law`                                                | rg-finaiops-prod | eastus2      |
| Azure AD App         | `FinAiOps Web` (appId `726ad9cb-0bc1-40df-a328-1430c7fa3ba2`) | —                | tenant TI724 |

---

## Features en producción

| Feature                                  | Status                    | Notas                                                                                           |
| ---------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------- |
| Sign-in con Azure AD + allowlist         | live                      | `auth/sign-in`, módulo admin de allowlist                                                       |
| Overview / Spending / Trends / Anomalies | live                      | Heredados de Fase 0                                                                             |
| Tag Quality (5 subpáginas)               | live                      | Coverage, consistency, alignment, trends, plan-ai                                               |
| Chat AI                                  | live                      | Anthropic + tool-use (run_focus_query, propose_chart). Deuda: ver "Parked"                      |
| **Explorer**                             | **live desde 2026-05-12** | Self-service de costo FOCUS 1.0r2. Spec: `docs/superpowers/specs/2026-05-12-explorer-design.md` |
| 4 subscriptions TI724 nuevas             | live                      | Agregadas 2026-05-11                                                                            |

---

## Deuda detectada / pending tasks

| Pri    | Item                                                 | Tipo      | Detalle                                                                                                                                                                                                                                                                                                                           |
| ------ | ---------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P3** | Refactor `schema.ts` a `INFORMATION_SCHEMA` runtime  | Polish    | `apps/web/src/lib/anthropic/prompts/schema.ts` declara la lista de columnas hard-coded. Hoy refleja correctamente las 104 cols de silver (validado 2026-05-15) → **no hay bug**, el chat funciona. El refactor seguiría siendo útil para self-documenting y evitar drift futuro, pero **se hace junto con el upgrade FOCUS 1.2**. |
| **P3** | Explorer follow-ups menores                          | Polish    | Dedup `fmtCurrency` (chart vs table), revisar mensaje del skeleton de loading (sale incluso en consultas rápidas), parse fechas como UTC explícito en el server.                                                                                                                                                                  |
| **P3** | Refactor `lib/fabric/queries/spend.ts` (40 símbolos) | Tech debt | Split por granularidad temporal (daily/monthly) + extraer módulo común de WHERE-builders. Mismo patrón para `server/services/trends.ts`. **No hacer antes del upgrade FOCUS 1.2** (sería trabajo doble).                                                                                                                          |
| **P3** | Refactor admin actions / Anthropic tools             | Tech debt | El Graphify detectó cohesión 0.05 en la comunidad "Server Actions & Anthropic Tools" (52 nodos) — mezcla allowed-users actions con bootstrap de chat y tools. Separar `features/admin/` y `features/chat-tools/`.                                                                                                                 |
| Future | FOCUS 1.2 upgrade                                    | Roadmap   | Azure CM ya exporta 1.2. Scoping pendiente: rename map 1.0r2→1.2, impacto en gold, re-map del catálogo (`ProviderName → ServiceProviderName`, etc.). Va a tocar `spend.ts` + `trends.ts` + `explorer.ts`, así que cualquier refactor de esos archivos espera a esta sesión. Sesión propia futura.                                 |

---

## Incidentes recientes

- **2026-05-06**: la sesión paralela de Numerario subió notebooks regenerados al workspace compartido `ws-test`, escribiendo schema nuevo (`silver_daily`/`gold_monthly_consolidated`) y rompiendo las 11 tablas que FinAiOps leía. Resultado: data congelada en May 5 / Apr 30 en el frontend.
- **2026-05-11**: cutover de aislamiento. Workspace nuevo `ws-finaiops-prod` + KV nuevo `kv-finaiops-prod`. Container App repuntado vía env vars. 5 notebooks originales (de FOCUS) re-subidos al workspace nuevo. SP `sp_kpi_reader_test` asignado Viewer.
- **2026-05-12**:
  - Explorer v1 implementado, mergeado a main, deployado (commit `96062b8` → revision `0000034`).
  - Fix de "e.toISOString is not a function" en filtros de fecha (`ff708ad`) — causa: dos hooks de nuqs con parsers distintos sobre la misma URL key.
  - Fix paralelo FOCUS 1.0r2 estricto en `~/FOCUS/` (`13973e6`) — silver ahora garantiza las 43 columnas.
  - STATE.md creado como fuente de verdad evergreen (`e840301`).
  - Explorer expone `x_ResourceGroupName` como única extensión Azure aprobada (`b2e1a58`).
- **2026-05-13**: `/graphify . --mode deep` corrido sobre el repo. Resultado: 1.227 nodos · 2.033 edges · 169 comunidades. Reporte en `graphify-out/GRAPH_REPORT.md`.
- **2026-05-15** (hoy):
  - Limpieza basada en hallazgos del Graphify (commit `af22c02`): borrados `data-context-for-frontend.md` y `docs/DEPLOY_NOTES.md`, movidos los 2 KPI catalog drafts a `docs/sessions/`, STATE.md reorganizado con portada "En una página" + deuda P0/P1/P2/P3.
  - **Node 24 readiness (Issue #1) cerrado** (commit `d38afdc`, 18 días antes del deadline 2026-06-02). Bumpeadas: `actions/checkout v4→v6`, `azure/login v2→v3`, `actions/setup-node v4→v6`, `pnpm/action-setup v4→v6`. Deploy verde en 4m02s, smoke test al `/api/health` pasó.
  - **Validación del schema real de silver_focus_cost**: 104 cols (44/45 FOCUS 1.0r2 + 8 post-1.0r2 + 52 ext Azure). `Tags` no existe como columna (MapType, vive en `monthly_spend_by_tag`). El "drift" P1 de `schema.ts` resultó ser un falso positivo — el LLM no genera SQL roto, las 8 cols post-1.0r2 sí existen. Herramienta de verificación nueva: `apps/web/scripts/verify-silver-schema.ts`.

---

## Otros productos (no confundir)

| Producto            | Repo                                                     | Estado                      | Workspace Fabric                               | Notas                                                                                      |
| ------------------- | -------------------------------------------------------- | --------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **FOCUS**           | `~/FOCUS` → `juanpper1984/FOCUS`                         | Data layer activo           | escribe a `ws-finaiops-prod` vía `dp_post_hub` | Producto que provee los datos.                                                             |
| **FinAIOps** (este) | `~/FinAiOps` → `juanpper1984/finaiops`                   | Producto live en producción | lee de `ws-finaiops-prod`                      | Lo que está corriendo.                                                                     |
| **Numerario**       | `~/TI724/numerario-focus` + `~/TI724/numerario-finaiops` | Pausado                     | vivía en `ws-test` (contaminado)               | Rebrand/refactor de FinAIOps. Schema FOCUS 1.2 multi-tenant. Causó el incidente del 6-may. |

---

## Cómo verificar la verdad en cualquier momento

```bash
# Workspace y SQL endpoint reales que la app está usando
az keyvault secret show --vault-name kv-finaiops-prod --name fabric-creds-test \
  --query "value" -o tsv | python3 -c "import json,sys;print(json.loads(sys.stdin.read()))"

# Env vars del container app
az containerapp show -n finaiops-web -g rg-finaiops-prod \
  --query "properties.template.containers[0].env" -o yaml

# Última revisión activa
az containerapp revision list -n finaiops-web -g rg-finaiops-prod \
  --query "[?properties.active].{rev:name, image:properties.template.containers[0].image}" -o table

# Último deploy
gh run list --limit 1 --branch main
```
