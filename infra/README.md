# Infrastructure (Bicep)

## Deploy

```bash
az deployment sub create \
  --location eastus2 \
  --template-file infra/main.bicep \
  --parameters infra/parameters/prod.bicepparam
```

Before the first deploy, replace `<rg-of-kv-kpi-platform>` in `parameters/prod.bicepparam` with the actual resource group name of the shared Fabric-creds Key Vault `kv-kpi-platform` (legacy name kept from a discontinued sibling product; it is the live vault holding the Fabric service principal credentials).

## Post-deploy hardening (manual, one-time)

The role assignment for the shared Fabric-creds Key Vault (`kv-kpi-platform`) currently grants `Key Vault Secrets User` on the entire vault. Tighten it to scope only the `fabric-creds-test` secret:

```bash
PRINCIPAL_ID=$(az containerapp show -n finaiops-web -g rg-finaiops-prod --query identity.principalId -o tsv)
SECRET_ID=$(az keyvault secret show --vault-name kv-kpi-platform --name fabric-creds-test --query id -o tsv)
KV_RG=<rg-of-kv-kpi-platform>
KV_ID=$(az keyvault show --name kv-kpi-platform --resource-group $KV_RG --query id -o tsv)

# Remove broad assignment
az role assignment delete --assignee $PRINCIPAL_ID --scope $KV_ID

# Add narrow assignment scoped to the secret
az role assignment create --assignee $PRINCIPAL_ID --role "Key Vault Secrets User" --scope $SECRET_ID
```

## Modules

- `main.bicep` — orchestration at subscription scope
- `modules/log-analytics.bicep` — Log Analytics workspace + Application Insights
- `modules/container-registry.bicep` — ACR Basic
- `modules/postgres.bicep` — Postgres Flex Server with Azure AD auth
- `modules/key-vault.bicep` — kv-finaiops vault
- `modules/container-app.bicep` — Container Apps environment + Container App
- `modules/role-assignments.bicep` — managed identity → Key Vaults + ACR roles

## Parameters

- `parameters/prod.bicepparam` — production values

## Costs (estimated)

See spec section 8.5 for full breakdown. Total Fase 0: ~$80-160 USD/mes.
