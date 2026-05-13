# Estado actual — FinAiOps

> **Para Claude (futuros yo):** LEE ESTE DOC PRIMERO antes de responder cualquier pregunta sobre infraestructura, workspaces, secretos, data layer o estado del producto. Los demás docs (`DEPLOY_NOTES.md`, `data-context-for-frontend.md`) pueden estar viejos. Si encuentras algo que ya no coincide con la realidad, actualiza este archivo en el mismo commit.

> **Para Juan:** Este doc es la fotografía de hoy. Si cambia algo (cutover, rename, deploy nuevo), pídele a Claude que lo actualice — esa es la regla.

**Última actualización:** 2026-05-12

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

**Versión FOCUS:** 1.0r2 (43 columnas). Tras el fix paralelo en `~/FOCUS/` (`13973e6`) las 43 están garantizadas en silver — la pipeline corre con ese código desde el próximo `dp_post_hub` (06:00 UTC). Confirmar luego con `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='silver_focus_cost'`.

**Extensiones Azure expuestas (política):** sólo **`x_ResourceGroupName`** (commit `b2e1a58`, 2026-05-12). Justificación: el resource group de Azure vive embebido como segmento de path dentro de `ResourceId`; exponer la columna discreta hace trivial agrupar/filtrar por RG sin parsear strings. Cualquier nueva extensión Azure que se quiera exponer en el futuro debe documentarse acá con justificación. Otras extensiones (`MarketplacePublisher`, `MarketplaceOffer`, `CapacityReservation*`) permanecen excluidas en `FORBIDDEN_COLUMNS`.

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

| Item                                         | Tipo         | Detalle                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chat schema.ts alucina 4 columnas post-1.0r2 | Backend bug  | `apps/web/src/lib/anthropic/prompts/schema.ts` declara `InvoiceId`, `PublisherType`, `PricingCurrency`, `ChargeSubcategory`. Las primeras 3 son FOCUS 1.2 (no existen en 1.0r2 que es lo que silver tiene hoy); `ChargeSubcategory` no es FOCUS de ninguna versión. El LLM genera SQL que revienta. Fix de raíz: reemplazar lista hard-coded por `INFORMATION_SCHEMA.COLUMNS` runtime. ~1 día. Sesión propia futura. |
| Validación post-FOCUS-fix de las 43 cols     | Verificación | Cuando `dp_post_hub` haya corrido con el código `13973e6`, validar desde el SQL Endpoint que las 43 cols FOCUS 1.0r2 estén en `silver_focus_cost`.                                                                                                                                                                                                                                                                   |
| FOCUS 1.2 upgrade                            | Roadmap      | Azure CM ya exporta 1.2. Scoping pendiente: rename map 1.0r2→1.2, impacto en gold, re-map del catálogo de 381 use cases (`ProviderName → ServiceProviderName`). Sesión propia futura.                                                                                                                                                                                                                                |
| Node 20 en GitHub Actions                    | Tech debt    | Issue [#1](https://github.com/juanpper1984/finaiops/issues/1). Antes del **2026-06-02** GitHub fuerza Node 24 — hay que actualizar `actions/checkout@v4`, `azure/login@v2`, `pnpm/action-setup@v4`, `actions/setup-node@v4`.                                                                                                                                                                                         |
| Explorer follow-ups menores                  | Polish       | Dedup `fmtCurrency` (chart vs table), revisar mensaje del skeleton de loading (sale incluso en consultas rápidas), parse fechas como UTC explícito en el server.                                                                                                                                                                                                                                                     |
| Docs viejos                                  | Limpieza     | `docs/DEPLOY_NOTES.md` y `data-context-for-frontend.md` quedaron del estado pre-cutover (referencian `ws-test`, `kv-kpi-platform`). Marcar OUTDATED o reescribir.                                                                                                                                                                                                                                                    |

---

## Incidentes recientes

- **2026-05-06**: la sesión paralela de Numerario subió notebooks regenerados al workspace compartido `ws-test`, escribiendo schema nuevo (`silver_daily`/`gold_monthly_consolidated`) y rompiendo las 11 tablas que FinAiOps leía. Resultado: data congelada en May 5 / Apr 30 en el frontend.
- **2026-05-11**: cutover de aislamiento. Workspace nuevo `ws-finaiops-prod` + KV nuevo `kv-finaiops-prod`. Container App repuntado vía env vars. 5 notebooks originales (de FOCUS) re-subidos al workspace nuevo. SP `sp_kpi_reader_test` asignado Viewer.
- **2026-05-12** (hoy):
  - Explorer v1 implementado, mergeado a main, deployado (commit `96062b8` → revision `0000034`).
  - Fix de "e.toISOString is not a function" en filtros de fecha (`ff708ad`) — causa: dos hooks de nuqs con parsers distintos sobre la misma URL key.
  - Fix paralelo FOCUS 1.0r2 estricto en `~/FOCUS/` (`13973e6`) — silver ahora garantiza las 43 columnas.
  - STATE.md creado como fuente de verdad evergreen (`e840301`).
  - Explorer expone `x_ResourceGroupName` como única extensión Azure aprobada (`b2e1a58`).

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
