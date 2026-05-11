# Deploy Notes — Fase 0 primer despliegue

**Fecha:** 2026-04-28
**Branch:** `fase-0-mvp`
**Versión final:** `v0.1.7`
**URL:** https://finaiops-web.agreeablemoss-dd0b8e8c.eastus2.azurecontainerapps.io

## Recursos creados en Azure

| Recurso              | Nombre             | RG               | Region       | Notas                                                                                                             |
| -------------------- | ------------------ | ---------------- | ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Resource Group       | `rg-finaiops-prod` | —                | `eastus2`    | Contenedor de todo                                                                                                |
| Container Registry   | `finaiopsacr`      | rg-finaiops-prod | eastus2      | Basic SKU; 8 builds (`web:v0.1.0`..`v0.1.7`, `latest`)                                                            |
| Postgres Flex Server | `finaiops-pg`      | rg-finaiops-prod | eastus2      | B1ms, v16, public access con firewall + Azure services rule                                                       |
| Postgres database    | `finaiops`         | (en finaiops-pg) | —            | 14 tablas + 5 dashboards system seedeados                                                                         |
| Log Analytics        | `finaiops-law`     | rg-finaiops-prod | eastus2      | Retención 30d                                                                                                     |
| App Insights         | `finaiops-ai`      | rg-finaiops-prod | eastus2      | Conectado al workspace                                                                                            |
| Container Apps Env   | `finaiops-cae`     | rg-finaiops-prod | eastus2      | Logs → Log Analytics                                                                                              |
| Container App        | `finaiops-web`     | rg-finaiops-prod | eastus2      | 1-3 réplicas, system-assigned identity, FQDN: `finaiops-web.agreeablemoss-dd0b8e8c.eastus2.azurecontainerapps.io` |
| Azure AD App         | `FinAiOps Web`     | —                | tenant ti724 | appId `726ad9cb-0bc1-40df-a328-1430c7fa3ba2`                                                                      |

## Secretos en `kv-kpi-platform` (vault compartido, opción A del spec; nombre legacy de un producto sibling discontinuado)

| Secret                                | Origen                      | Uso                                 |
| ------------------------------------- | --------------------------- | ----------------------------------- |
| `fabric-creds-test`                   | preexistente del data layer | conexión SQL a Fabric (sin prefijo) |
| `anthropic-api-key`                   | preexistente                | Claude API (sin prefijo)            |
| `finaiops-postgres-connection-string` | nuevo                       | Drizzle → finaiops-pg               |
| `finaiops-nextauth-secret`            | nuevo (32 bytes random)     | encryption de cookies               |
| `finaiops-azure-ad-client-secret`     | nuevo (de la app reg)       | OAuth con Azure AD                  |

El código (`lib/secrets.ts`) detecta cuando ambas env vars `KV_FINAIOPS_URI` y `KV_FABRIC_URI` apuntan al mismo vault y agrega prefijo `finaiops-` automáticamente para evitar colisiones con secrets propiedad de otros workloads que comparten ese vault.

## Role assignments

Managed identity del Container App (`ddd049ed-78db-4d87-a1d6-aed05480225f`):

- **Key Vault Secrets User** sobre `kv-kpi-platform` (full vault — TODO: tightenear a secret-scoped post-launch)
- **AcrPull** sobre `finaiopsacr`

## Variables de entorno del Container App

```
KV_FINAIOPS_URI=https://kv-kpi-platform.vault.azure.net
KV_FABRIC_URI=https://kv-kpi-platform.vault.azure.net
AZURE_AD_CLIENT_ID=726ad9cb-0bc1-40df-a328-1430c7fa3ba2
AUTH_URL=https://finaiops-web.agreeablemoss-dd0b8e8c.eastus2.azurecontainerapps.io
AUTH_TRUST_HOST=true
AUTH_ALLOWED_EMAILS=juan.perez@ti724.com,juan.admin@ti724.com
NODE_ENV=production
USE_FAKE_DATA=false
```

## Cosas que tuve que arreglar en vivo

Documento porque vamos a tropezar con esto en el próximo deploy o ambiente:

### 1. `pg_uuidv7` no está allowlisted en Azure Postgres Flex

**Síntoma:** `db:push` falla con "function uuid_generate_v7 does not exist"
**Fix:** Habilitar `uuid-ossp` en server params + reemplazar `uuid_generate_v7()` por `uuid_generate_v4()` en todos los schemas.
**Prevención:** El schema actual ya usa v4 — el README de `apps/web/drizzle/` documenta el swap.

### 2. NextAuth Drizzle adapter espera tablas singulares (`user`, `account`, ...)

**Síntoma:** `Failed query: select "user"."id" ...`
**Fix:** Pasar el schema explícito al adapter (`DrizzleAdapter(db, { usersTable: users, ... })`) + agregar columnas `email_verified` e `image` que el adapter requiere + hacer `azure_oid` nullable.
**Prevención:** El código ya pasa el schema explícito.

### 3. Next.js 16 rechaza `proxy.ts` con `export const proxy = auth(...)`

**Síntoma:** `The Proxy file "/proxy" must export a function named 'proxy' or a default function.`
**Fix:** Eliminar `proxy.ts` por completo y mover el auth check al layout `(dashboard)/layout.tsx`.
**Prevención:** El auth check vive en el layout. Si en Fase 1 querés middleware real, investigar el patrón de NextAuth split-config con `authConfig` edge-safe.

### 4. NextAuth necesita `AUTH_URL` + `AUTH_TRUST_HOST` en Container Apps

**Síntoma:** Después del login, redirección a `0.0.0.0:3000` (o similar) → `ERR_CONNECTION_REFUSED`.
**Fix:** Setear `AUTH_URL` con la URL pública y `AUTH_TRUST_HOST=true` para que confíe en `x-forwarded-host`.
**Prevención:** Documentado en este archivo + variables de entorno arriba.

### 5. Schema real de Fabric difiere de la doc

La doc `data-context-for-frontend.md` describe columnas que no existen. El schema real:

| Tabla                    | Columnas reales (lo importante)                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `daily_anomaly_baseline` | `effective_cost` (no `billed_cost`), `rolling_30d_avg` (no `baseline_30d`), `region_id` (no `region`), sin `sub_account_name` |
| `daily_spend_fact`       | sin `service_category`, sin `sub_account_name`, `region_id`                                                                   |
| `monthly_spend_fact`     | `billing_month` (no `charge_period_start`), sin `sub_account_name`                                                            |
| `monthly_spend_by_tag`   | `billing_month`, sin `service_category`/`service_name`/`sub_account_name`                                                     |
| `silver_focus_cost`      | tiene `sub_account_name`                                                                                                      |

**Fix aplicado:** Queries adaptados a las columnas reales. `sub_account_name` se obtiene de `lib/fabric/sub-account-map.ts` (hardcoded para 3 subs en Fase 0).

### 6. Next.js 16 prohíbe pasar funciones server→client

**Síntoma:** `Functions cannot be passed directly to Client Components ...`
**Fix:** Reemplazar `valueFormatter={fmt}` por `currency="USD"` + `formatter="currency"` en chart components. Pre-formatear strings server-side en row data y dropear `render` callbacks en columnas de DataTableCard.
**Prevención:** Patrón documentado: si hay que pasar lógica al client, ponerla DENTRO del componente client (no inyectada por server).

## Cómo redeployar

```bash
# 1. Commit a fase-0-mvp (o main cuando hagamos PR)
git add . && git commit -m "..."

# 2. Build remoto en ACR
az acr build --registry finaiopsacr --image web:vX.Y.Z --image web:latest \
  --file apps/web/Dockerfile .

# 3. Update Container App
az containerapp update --name finaiops-web --resource-group rg-finaiops-prod \
  --image finaiopsacr.azurecr.io/web:vX.Y.Z

# 4. Smoke test
curl https://finaiops-web.agreeablemoss-dd0b8e8c.eastus2.azurecontainerapps.io/api/health
```

GitHub Actions deploy workflow hace esto automáticamente cuando se haga push a `main`.

## Migrations (cuando cambia el schema)

Postgres tiene firewall con solo Azure services. Para correr `drizzle-kit push` desde local:

```bash
MY_IP=$(curl -s https://api.ipify.org)
az postgres flexible-server firewall-rule create \
  -g rg-finaiops-prod -n finaiops-pg \
  -r allow-dev-ip --start-ip-address $MY_IP --end-ip-address $MY_IP

# El password lo guardé en /tmp/finaiops-pg-pw.txt durante el deploy.
# Si no lo tenés, leelo del KV: az keyvault secret show --vault-name kv-kpi-platform --name finaiops-postgres-connection-string -o tsv
DATABASE_URL='postgres://finaiopsadmin:PASSWORD@finaiops-pg.postgres.database.azure.com:5432/finaiops?sslmode=require' \
  pnpm --filter web db:push

# Limpieza
az postgres flexible-server firewall-rule delete \
  -g rg-finaiops-prod -n finaiops-pg \
  -r allow-dev-ip --yes
```

## Fixes pendientes de hardening

1. **Tightenar role assignment de KV** — actualmente full vault, debería ser scoped al secret `fabric-creds-test`. Procedimiento en `infra/README.md`.
2. **Postgres Private Endpoint** — actualmente public access con firewall. Para Fase 1 multi-tenant, mover a VNet integration.
3. **Custom domain** — el FQDN auto-generado de Container Apps es feo. `az containerapp hostname add` para `finaiops.ti724.com` o similar.
4. **GitHub repo + Actions** — el código está en local; subir el repo y configurar secrets `AZURE_CLIENT_ID`/`AZURE_TENANT_ID`/`AZURE_SUBSCRIPTION_ID` en GitHub para auto-deploy.
5. **Anthropic API key real** — `kv-kpi-platform/anthropic-api-key` está allí pero verificar si tiene quota / es la cuenta de prod.
