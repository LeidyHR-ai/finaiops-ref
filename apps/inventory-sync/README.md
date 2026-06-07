# inventory-sync

Standalone Container Apps Job that snapshots every Azure resource visible to the
FinAiOps identity into Postgres (`azure_inventory` table). Runs daily via the
`finaiops-inventory-sync` Job; one Job execution = one full sweep.

## What it does

1. Authenticates with `DefaultAzureCredential` (Managed Identity in Azure,
   `az login` locally).
2. Reads the Postgres connection string from Key Vault
   (`finaiops-postgres-connection-string`).
3. Pages through Azure Resource Graph (`resources` table, page size 1000)
   using the `$skipToken` cursor.
4. Fetches the subscription list to enrich rows with `subscription_name`.
5. Upserts rows in batches of 100 (`ON CONFLICT (resource_id)` updates every
   mutable column, preserves `tenant_id` and `first_seen_at`).
6. Soft-deletes any row in tenant `TI724` whose `last_synced_at` predates the
   run's `startTime` (resources that disappeared since the prior sweep).

## Build

```bash
cd apps/inventory-sync
npm install
npm run build
```

`npm run typecheck` runs `tsc --noEmit` if you only need verification.

## Run locally

Requires `az login` in the same shell (the credential picks up your CLI session)
and the KV URI:

```bash
export KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net/
node dist/main.js
```

For the run to succeed locally your user must have:

- `Key Vault Secrets User` on `kv-finaiops-prod` (to read the connection string),
- `Reader` on the Management Group whose resources you want to enumerate,
- Network reachability to `finaiops-pg` (the prod Postgres firewall workflow
  applies: temporary firewall rule for your public IP, cleaned up after).

## Deploy

Out of scope for this repo. The release pipeline performs:

```bash
docker build -t finaiopsacr.azurecr.io/inventory-sync:<tag> .
docker push finaiopsacr.azurecr.io/inventory-sync:<tag>
# Bicep deploy of finaiops-inventory-sync Job (SystemAssigned identity).
# Role assignment (Reader on Mgmt Group TI724) applied inline post-deploy.
```

## Environment

| Var               | Required | Notes                      |
| ----------------- | -------- | -------------------------- |
| `KV_FINAIOPS_URI` | yes      | URI of `kv-finaiops-prod`. |

The Postgres connection string is read from Key Vault, never from the env.

## Tenant scoping (V1 limitation)

Every row is written with `tenant_id = 'TI724'` (hardcoded). Multi-tenant
support is out of scope for V1; see the multi-tenant strategy memo for the
roadmap.
