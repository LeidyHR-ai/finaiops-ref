# Estado actual — FinAiOps

> **Para Claude (futuros yo):** ESTE ES EL ÚNICO DOC DE ESTADO. Léelo primero antes de cualquier pregunta sobre infra, workspaces, secretos, data layer, scope o features. Los docs viejos `DEPLOY_NOTES.md` y `data-context-for-frontend.md` fueron eliminados (2026-05-15). Si algo de aquí ya no coincide con la realidad, actualiza este archivo en el mismo commit.

> **Para Juan:** Este doc es la fotografía de hoy. Si cambia algo (cutover, rename, deploy, decisión de scope), pídele a Claude que lo actualice — esa es la regla.

**Última actualización:** 2026-05-18 (noche)

---

## En una página: qué es, cómo vamos, qué sigue

**Qué es.** FinAiOps es una webapp FinOps que lee costos de Azure desde Microsoft Fabric (dialecto FOCUS de Azure CM — base v1.0 + adds v1.2; detalle en sección "Capa de datos") y los presenta en 7 features: Overview, Spending, Trends, Anomalies, Tag Quality, Explorer y Chat AI. Single-tenant, mono-cliente (TI724), Fase 0 / MVP.

**Cómo vamos.** Live en producción desde el cutover del 2026-05-11 (workspace `ws-finaiops-prod` + `kv-finaiops-prod`). Explorer v1 mergeado el 2026-05-12. FOCUS 1.0r2 estricto garantizado en silver desde el commit `13973e6` del repo paralelo `~/FOCUS/`. Sin staging — push a `main` = producción visible en ~4-5 min.

**Qué sigue.** Sin P0/P1 críticos activos. La deuda restante es polish (P3) y el upgrade FOCUS 1.2 (Future).

**2026-05-18:** cerraron dos hitos grandes — Camino B Explorer (pipeline `Tags_json` en silver via sesión paralela `~/FOCUS/`, commit FinAiOps `d335453`) y migración del filtro global al modelo "page-level filter bar". Detalle en `docs/sessions/2026-05-18-page-control-bar-migration-recap.md`.

**2026-05-16/17:** cerró el eje de unit cost por aplicación con granularidad diaria, de punta a punta. Nueva gold table `daily_spend_by_tag` en pipeline `~/FOCUS` con rolling window 35 días (commit `8045f3e`). Dos bugs latentes de tag conventions en el producto fixed y deployed (commit `e55f596`): default `'Application'` → `'Application_Service'` real de TI724, y bucket `_untagged_` filtrado en columna correcta (`tag_key`, no `tag_value`). Tag Coverage en prod pasó de reportar 100% falso a 58.5% real. Adicional: biblioteca FOCUS curada disponible en `agents/library/` — 32 KPIs + 20 fórmulas + 64 use cases + 1.090 Azure VM SKUs — brief-grade comercial.

_(2026-05-15 cerraron los dos P0 anteriores: bump de GitHub Actions para Node 24 — commit `d38afdc`, deploy verde en 4m02s — y validación del schema real de silver — herramienta nueva en `apps/web/scripts/verify-silver-schema.ts`. El supuesto "drift" de `apps/web/src/lib/anthropic/prompts/schema.ts` resultó ser un mal diagnóstico: el chat NO genera SQL roto.)_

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

| Recurso                    | Valor actual                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Workspace Fabric           | **`ws-finaiops-prod`** (id `1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Lakehouse                  | `lh_focus_data` (id `aeb24030-b117-42e0-aac6-d08b07cf63ac`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| SQL Endpoint               | `p3ujib3glrcuvkb5nr3vvcjxqu-txfmggxo6ruuvk2ghjivxjt2ci.datawarehouse.fabric.microsoft.com`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Pipeline FOCUS que escribe | `dp_post_hub` (id `687115d7-0241-4bb9-9a20-b7cb619c4fe4`), schedule `c2688b09-...`, **daily 01:00 UTC** (cambiado 2026-05-19 — esperando validación de hipótesis A de exports a 00:20 UTC, ver `docs/sessions/2026-05-18-azure-cm-export-resync.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Service Principal lector   | `sp_kpi_reader_test` (clientId `e8aeabf7-b60c-4816-b190-61de876d2857`), rol Viewer sobre el workspace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Tenant                     | `0794e87e-5c66-4a45-a83d-6c775a893785`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Azure CM exports (FOCUS)   | Storage `focusdevlanding/focus-test/` — **7 prefixes (1 daily MTD por sub) + 7 monthly TheLastMonth**. Subs: FinOps, 12K, CLIENTES-PRODUCCION, TI724-PRODUCCION, TI724-PRUEBAS, TI724-AI-PRODUCCION, TI724-AI-PRUEBAS. **Orchestrator Fabric `dp_focus_export_trigger`** (id `18c5c4be-c468-4699-9bfb-97042fdb7d0d`, schedule `8877fa46-...`, daily 04:00 UTC) dispara los 7 daily via POST /run → Wait 45min → Execute `dp_post_hub`. Auth: SP `sp_focus_export_trigger` con Cost Management Contributor (creds en kv-finaiops-prod, secret expira 2028-05-20). Shipped por sesión ~/FOCUS/ commit `7884930` el 2026-05-20. Los monthly mantienen schedule automático. Doc: `docs/sessions/2026-05-19-export-trigger-pipeline-prompt.md`. |

**Dialecto FOCUS:** Azure CM (mezcla de v1.0 + renombres v1.3 + adds v1.2). NO es "1.0 estricto" — Azure ya exporta cosas post-v1.0. v1.1 no figura porque no fue adoptado comercialmente por ningún CSP. Realidad medida 2026-05-15 con `apps/web/scripts/verify-silver-schema.ts`:

- **104 columnas totales** en `silver_focus_cost`.
- **40 cols FOCUS v1.0 con nombre canónico match** + **3 cols con nombre renombrado en v1.3** (`ProviderName` / `PublisherName` / `InvoiceIssuerName`; en v1.0 eran `Provider` / `Publisher` / `Invoice Issuer`). Tags (44ª col v1.0) es MapType — vive aparte en `monthly_spend_by_tag` y `daily_spend_by_tag`, no como col escalar.
- **6 cols post-v1.0 que Azure CM ya exporta** (todas se introducen via el export Azure v1.2, no via v1.1 que nunca fue adoptado comercialmente): `BillingAccountType`, `SubAccountType`, `InvoiceId`, `PricingCurrency`, `CapacityReservationId`, `CapacityReservationStatus`.
- **4 cols Azure-only sin prefijo `x_`** (NO son FOCUS estándar en v1.0 hasta v1.4-cr): `PublisherType`, `MarketplacePublisher`, `MarketplaceOffer`, `ChargeSubcategory`. En `FORBIDDEN_COLUMNS` del Explorer hoy.
- **52 extensiones Azure (`x_*`) — first-class del producto:** 14 expuestas como filtros en Explorer (`x_ResourceGroupName` es la más crítica — RG embebido en `ResourceId`, sin esto habría que parsear ARM paths), resto excluidas por política (métricas numéricas, CSP/Reseller null, IDs redundantes, detalle SKU granular).

Re-correr el script tras cualquier deploy del pipeline `~/FOCUS/` para detectar deriva.

**Tablas gold disponibles para consumo del producto** (en `lh_focus_data`, columna fecha distinta según tabla):

| Tabla                                                                                                                                        | Granularidad                                                       | Cobertura temporal  | Notas                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `silver_focus_cost`                                                                                                                          | charge-level (sub-diario)                                          | full history        | Fuente. `Tags` NO es columna escalar.                                                                                                                       |
| `monthly_spend_fact`                                                                                                                         | mes × subaccount × service × category × charge × currency          | full history        | Sin tags.                                                                                                                                                   |
| `daily_spend_fact`                                                                                                                           | día × subaccount × region × service × category × charge × currency | últimos 35 días     | Sin tags.                                                                                                                                                   |
| `monthly_spend_by_tag`                                                                                                                       | mes × subaccount × billing_currency × tag_key × tag_value          | full history        | Columna fecha: `billing_month`.                                                                                                                             |
| **`daily_spend_by_tag`**                                                                                                                     | **día × subaccount × billing_currency × tag_key × tag_value**      | **últimos 35 días** | **NEW 2026-05-16 (commit `8045f3e` en `~/FOCUS`).** Columna fecha: `charge_period_start` (NO `billing_month` — asimetría intencional con la tabla mensual). |
| `monthly_unit_cost`                                                                                                                          | mes × subaccount × resource_type × sku_id × region                 | full history        | `cost_per_unit` ya materializado (VM-hora por SKU).                                                                                                         |
| `monthly_commitment`, `monthly_invoice`, `monthly_marketplace`, `monthly_savings_rate`, `monthly_carbon_per_spend`, `daily_anomaly_baseline` | —                                                                  | —                   | Ver `apps/web/src/lib/anthropic/prompts/schema.ts` para schema exacto de cada una.                                                                          |

**Bucket `_untagged_`** (en `monthly_spend_by_tag` y `daily_spend_by_tag`): estructura real `(tag_key='_untagged_', tag_value='')`. **NO filtrar por `tag_value = '_untagged_'`** — siempre devuelve 0. Filtrar por `tag_key = '_untagged_'`. Para coverage por un tag específico: `WHERE tag_key IN (X, '_untagged_')` + `CASE WHEN tag_key = '_untagged_'`.

**Tag canónico "aplicación" en TI724 prod:** `'Application_Service'` (NO `'Application'` — éste último era default histórico de fake-data, no existe en datos reales). Verificado empíricamente 2026-05-16. Para futuros tenants: per-tenant configurable vía `DEFAULT_TAG_KEY_CANONICAL` (`apps/web/src/lib/config/tags.ts`).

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

| Pri    | Item                                                           | Tipo                    | Detalle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------ | -------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ~~P1~~ | ~~D-1 data undercounting en charts diarios~~                   | **RESUELTO 2026-05-20** | Diagnóstico final: schedule de exports nuestros mal configurado (no Azure latency). ti724pru corría 03:42 UTC del día sgte (DESPUÉS del pipeline 06:00 UTC) → causa raíz. Fix aplicado: DELETE+CREATE de los 7 exports + pipeline a 01:00 UTC (sesión `~/FOCUS/` commit `1bdb114`). Resultado smoke test: D-2 al 99%. Excepción no bloqueante: TI724-PRUEBAS captura solo 8h por su export 08:00 UTC ($0.61/día). Deuda opcional: orchestrator on-demand para llegar a 100% en TI724-PRUEBAS, ver `docs/sessions/2026-05-19-export-trigger-pipeline-prompt.md`. Detalle completo en `docs/sessions/2026-05-18-azure-cm-export-resync.md`. |
| **P3** | `getDailySpendByTag()` en `lib/fabric/queries/tags.ts`         | Feature work            | Función paralela a `getMonthlySpendByTag` que use `charge_period_start` (NO `billing_month`). Habilita pantalla daily Cost per Application contra `daily_spend_by_tag`. UI route: selector daily-vs-monthly o detección automática por window.                                                                                                                                                                                                                                                                                                                                                                                            |
| **P3** | UX empty state para UTC cutoff                                 | UX                      | Frontend en zona UTC-5 a las 23:00 local puede pedir día aún no procesado por el pipeline. Mostrar "datos del [date] se actualizan a las 06:00 UTC" en lugar de 0. Mismo patrón que `daily_spend_fact`.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **P3** | Sync `sku_reference.json` → tabla Delta en Fabric              | Data engineering        | Notebook Spark ~5 líneas (`spark.read.json(...).write.saveAsTable('lh_focus_data.sku_reference')`). Desbloquea Cost per Core-Hour y Cost per GB-RAM-Hour como features visibles via SQL endpoint. Refresh mensual con `agents/scripts/fetch-sku-reference.mjs`.                                                                                                                                                                                                                                                                                                                                                                           |
| **P3** | Sweep amplio post-fix de tag conventions                       | Verificación            | El fix de 2026-05-17 se hizo por grep de 2 patrones específicos. Falta sweep por endpoints API, chat tools, exports, etc. para confirmar que no quede ningún lugar con asunción del tag canónico viejo o filtro `_untagged_` en columna incorrecta.                                                                                                                                                                                                                                                                                                                                                                                       |
| **P3** | Explorer UX: bucket untagged                                   | Polish                  | `buildMonthlyTagSql` muestra el untagged como `_untagged_=` (con `=` colgando). Cosmético, no bug. Cambiar a `(untagged)` via `CASE WHEN tag_key = '_untagged_' THEN '(untagged)' ELSE tag_key + '=' + tag_value END`.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ~~P3~~ | ~~Explorer: camino B — JOIN para cruzar tags con dims no-tag~~ | **SHIPPED 2026-05-18**  | Pipeline change `Tags_json NVARCHAR(MAX)` deployado por sesión paralela `~/FOCUS/` (commit `9608a96`, 140k filas validadas). FinAiOps commit `d335453`: nuevo routing en `runExplorerQuery` — caso puro tag → tag tables (camino A); tag + non-tag con tag*key específico → silver con `JSON_VALUE(Tags_json, '$.<key>')`; falta tag_key específico → error útil con guidance. SQL injection guard sobre tag_key (regex `[A-Za-z0-9*-]+`). Validado 5/5 casos vs prod TI724.                                                                                                                                                              |
| ~~P3~~ | ~~Migración filtro global → page-level filter bar~~            | **SHIPPED 2026-05-18**  | Fase 1 (`714a59f`): `PageControlBar` pilot en /explorer. Fase 2 (`234d63b`): aplicación a Overview/Spending/Trends/Anomalies/Tag Quality + exposición de palancas locales (vista, gran, stack, sev, tag) como UI. Fase 3 (`605a689`): eliminación de `GlobalFiltersBar` + `DateRangeFilter` (popover) + wrapper conditional. Bonus fixes en el camino: `1e80c86` (stack region en monthly trends usa silver, antes fallback wrong a service_category), `53acc2d` (stack subscription resuelve SubAccountName via LEFT JOIN selectivo).                                                                                                    |
| **P3** | Detector de huérfanos SKU semanal                              | Data ops                | SQL listo en `agents/library/sku_reference_orphans.sql`. Falta wirelo a un job recurrente (Fabric Pipeline / Logic App / Power Automate) que dispare alerta si aparecen SKUs en silver no mapeados en sku_reference con costo >$10/mes.                                                                                                                                                                                                                                                                                                                                                                                                   |
| **P3** | Refactor `schema.ts` a `INFORMATION_SCHEMA` runtime            | Polish                  | `apps/web/src/lib/anthropic/prompts/schema.ts` declara la lista de columnas hard-coded. Hoy refleja correctamente las 104 cols de silver (validado 2026-05-15) → **no hay bug**, el chat funciona. El refactor seguiría siendo útil para self-documenting y evitar drift futuro, pero **se hace junto con el upgrade FOCUS 1.2**.                                                                                                                                                                                                                                                                                                         |
| **P3** | Explorer follow-ups menores                                    | Polish                  | Dedup `fmtCurrency` (chart vs table), revisar mensaje del skeleton de loading (sale incluso en consultas rápidas), parse fechas como UTC explícito en el server.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **P3** | Refactor `lib/fabric/queries/spend.ts` (40 símbolos)           | Tech debt               | Split por granularidad temporal (daily/monthly) + extraer módulo común de WHERE-builders. Mismo patrón para `server/services/trends.ts`. **No hacer antes del upgrade FOCUS 1.2** (sería trabajo doble).                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **P3** | Refactor admin actions / Anthropic tools                       | Tech debt               | El Graphify detectó cohesión 0.05 en la comunidad "Server Actions & Anthropic Tools" (52 nodos) — mezcla allowed-users actions con bootstrap de chat y tools. Separar `features/admin/` y `features/chat-tools/`.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **P3** | Cleanup completo de currency state                             | Tech debt               | Currency UI ya removida (`currency-filter.tsx` huérfano borrado 2026-05-18). Pero el state `cur` sigue en `useGlobalFilters` + `parseGlobalFiltersFromSearchParams` + services SQL (`f.cur                                                                                                                                                                                                                                                                                                                                                                                                                                                |     | 'USD'`). Como es siempre USD en TI724, todo el rastro es ruido. Decisión separada: borrar `cur` end-to-end o dejar como "extension point" multi-moneda futuro. |
| **P3** | Tag clave dropdown dinámico (Tag Quality + Spending)           | UX                      | Hoy `TagQualityControls` y `SpendingControls` exponen un dropdown hard-coded con 2 opciones (`Application_Service`, `Environment`). Sería poblar dinámicamente desde `monthly_spend_by_tag` (top N tag_keys por costo) — patrón equivalente al filter popover del Explorer. Útil cuando aparezca un tag nuevo en TI724 sin tener que tocar código.                                                                                                                                                                                                                                                                                        |
| **P3** | Páginas Tag Quality placeholder                                | Feature work            | `/tag-quality/plan-ai` y `/tag-quality/trends` son placeholders (no leen filtros, no se les aplicó `PageControlBar`). Plan-ai es Phase 8 (mini-chat con scope tag). Trends requiere historial de `tag_quality_runs` (job nightly aún no shipped). Ambas dejarlas como están hasta tener data/feature real.                                                                                                                                                                                                                                                                                                                                |
| **P2** | Tag Quality: unificar denominador headline vs by-service       | Inconsistencia data     | `getCoverageByService` (Codex round 2) usa silver + `JSON_VALUE` por categoría; `getTagQualityOverview.byCost` (headline) sigue usando `monthly_spend_by_tag` con sólo `tag_key='_untagged_'` como missing. Un recurso con otro tag distinto al seleccionado cuenta como missing en by-service pero NO en headline → score global optimista vs categorías más bajas. Reescribir headline+byResources con la misma semántica (silver+JSON_VALUE) o crear gold de coverage. Hallazgo Codex round 3 high.                                                                                                                                    |
| ~~P2~~ | ~~SubAccountName lookup escanea silver full-history~~          | **SHIPPED 2026-05-18**  | Pipeline change deployado: `dim_sub_account` (gold table, refresh diario, 7 filas en TI724) creada por sesión paralela `~/FOCUS/` commits 0ecfba0 + f7a1c79. En FinAiOps el LEFT JOIN ahora va contra `dim_sub_account` en lugar del subquery `MAX(name) GROUP BY` sobre silver. Riesgo de timeout 30s eliminado. Whitelist agregada en sql-guard. JOIN simulado validado vs prod: CLIENTES-PRODUCCION $11.384, TI724-PRODUCCION $2.021, FinOps $469.                                                                                                                                                                                     |
| Future | FOCUS 1.2 upgrade                                              | Roadmap                 | Azure CM ya exporta 1.2. Scoping pendiente: rename map 1.0r2→1.2, impacto en gold, re-map del catálogo (`ProviderName → ServiceProviderName`, etc.). Va a tocar `spend.ts` + `trends.ts` + `explorer.ts`, así que cualquier refactor de esos archivos espera a esta sesión. Sesión propia futura.                                                                                                                                                                                                                                                                                                                                         |
| Future | Sustainability (8 KPIs Carbon)                                 | Roadmap                 | OUT del MVP por decisión de scope (no gap técnico). Definidos en `agents/library/kpis.json` con `status: out_mvp`. Cuando se priorice: feed CO2e + RegionId mapping a renewable.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Future | Multi-tenant (Fase 1+)                                         | Roadmap                 | `DEFAULT_TAG_KEY_CANONICAL` debe pasar de constante env-overridable a resolver per-tenant (DB-driven). `sku_reference` debe poder ser per-tenant para custom SKUs negociadas. Allocation/chargeback flow estructuralmente cambia.                                                                                                                                                                                                                                                                                                                                                                                                         |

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
- **2026-05-15**:
  - Limpieza basada en hallazgos del Graphify (commit `af22c02`): borrados `data-context-for-frontend.md` y `docs/DEPLOY_NOTES.md`, movidos los 2 KPI catalog drafts a `docs/sessions/`, STATE.md reorganizado con portada "En una página" + deuda P0/P1/P2/P3.
  - **Node 24 readiness (Issue #1) cerrado** (commit `d38afdc`, 18 días antes del deadline 2026-06-02). Bumpeadas: `actions/checkout v4→v6`, `azure/login v2→v3`, `actions/setup-node v4→v6`, `pnpm/action-setup v4→v6`. Deploy verde en 4m02s, smoke test al `/api/health` pasó.
  - **Validación del schema real de silver_focus_cost**: 104 cols (44/45 FOCUS 1.0r2 + 8 post-1.0r2 + 52 ext Azure). `Tags` no existe como columna (MapType, vive en `monthly_spend_by_tag`). El "drift" P1 de `schema.ts` resultó ser un falso positivo — el LLM no genera SQL roto, las 8 cols post-1.0r2 sí existen. Herramienta de verificación nueva: `apps/web/scripts/verify-silver-schema.ts`.
- **2026-05-16**:
  - Sesión multi-agente para curar biblioteca FOCUS comercial. Resultado: `agents/library/` con 32 KPIs (clasificados Tier 1/2/3 por madurez unit-cost), 20 fórmulas (14 oficiales del curso FOCUS + 6 derivadas), 64 use cases, 1.090 Azure VM SKUs con specs (vCPU + GB-RAM + GB-storage). README brief-grade comercial. Memorias durables: `project_finaiops_commercial`, `project_ti724_tag_policy`, `user_finops_thesis_unit_cost`.
  - Pipeline `~/FOCUS`: nueva gold table `daily_spend_by_tag` (commit `8045f3e`, deployed prod). Aditivo, rolling 35-day window, refresh +3 min sobre baseline pre-deploy. Validación post-deploy: 16.197 rows, ventana exacta, 46 tag_keys distintos. Tag canónico real verificado: `'Application_Service'` (650 rows, 18 valores distintos en TI724), NO `'Application'`.
  - Pipeline `~/FOCUS`: nuevo CI guardrail "fabric*ipynb in sync with generator" (commit `f203fa2`, verde primer run). Previene drift entre `notebooks/build*_.py`y`notebooks/fabric_ipynb/_.ipynb` deployado.
- **2026-05-17** (madrugada):
  - **2 bugs latentes de tag conventions** fixed y deployed en producto (commit `e55f596`, deploy run `25980687648` en 3m47s):
    - Default `tag_key = 'Application'` no existía en datos reales TI724. Pantallas Tag Quality / Spending defaulteaban a un tag inexistente. Fix: nuevo `apps/web/src/lib/config/tags.ts` con `DEFAULT_TAG_KEY_CANONICAL` env-overridable (multi-tenant ready).
    - Bucket `_untagged_` vive en `tag_key` (no en `tag_value`). Código filtraba `tag_value === '_untagged_'` en 8 lugares y nunca matcheaba — Tag Coverage reportaba 100% falsamente en TI724. Fix: SQL `tag_key IN (X, '_untagged_')` + CASE en `tag_key`, TS filters por `tag_key`, `aggregateByTag` con composite key. Verificación end-to-end vs prod: untagged $997 USD, coverage 58.5% (real).
  - Schema doc del chat AI (`apps/web/src/lib/anthropic/prompts/schema.ts`) actualizado: clarifica bucket `_untagged_` en `tag_key`, documenta `daily_spend_by_tag` con su `charge_period_start`. El LLM ahora genera SQL correcto contra ambas tablas tag.
  - 4 scripts de validación reusables en `apps/web/scripts/`: `validate-daily-spend-by-tag.ts`, `validate-daily-spend-by-tag-deep.ts`, `check-untagged-structure.ts`, `sanity-check-untagged-fix.ts`.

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
