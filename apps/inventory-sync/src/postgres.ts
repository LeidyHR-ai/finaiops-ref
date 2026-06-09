import { DefaultAzureCredential } from '@azure/identity';
import { SecretClient } from '@azure/keyvault-secrets';
import { Client } from 'pg';

export interface InventoryRow {
  resource_id: string;
  name: string;
  type: string;
  sku: string | null;
  subscription_id: string;
  subscription_name: string;
  resource_group: string;
  location: string | null;
  power_state: string | null;
  provisioning_state: string | null;
  created_at: Date | null;
  tags: Record<string, unknown>;
  properties_blob: Record<string, unknown> | null;
}

/**
 * Loads the Postgres connection string from Key Vault.
 * Secret name: 'finaiops-postgres-connection-string'.
 * Vault URI is taken from KV_FINAIOPS_URI env var.
 */
export async function loadPgConnString(credential: DefaultAzureCredential): Promise<string> {
  const kvUri = process.env.KV_FINAIOPS_URI;
  if (!kvUri) {
    throw new Error('KV_FINAIOPS_URI environment variable is required');
  }
  const client = new SecretClient(kvUri, credential);
  const secret = await client.getSecret('finaiops-postgres-connection-string');
  if (!secret.value) {
    throw new Error("Secret 'finaiops-postgres-connection-string' is empty");
  }
  return secret.value;
}

/**
 * Connects to Postgres with the given connection string.
 * Uses Client (single connection — sufficient for the batched Job workload).
 */
export async function connect(connString: string): Promise<Client> {
  const client = new Client({ connectionString: connString });
  await client.connect();
  return client;
}

const UPSERT_SQL = `
INSERT INTO azure_inventory (
  resource_id, tenant_id, name, type, type_friendly, sku, subscription_id,
  subscription_name, resource_group, location, power_state, provisioning_state,
  created_at, tags, properties_blob, still_exists, first_seen_at, last_seen_at,
  last_synced_at
) VALUES (
  $1, 'TI724', $2, $3, NULL, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true, NOW(), NOW(), NOW()
) ON CONFLICT (resource_id) DO UPDATE SET
  name = EXCLUDED.name,
  type = EXCLUDED.type,
  sku = EXCLUDED.sku,
  subscription_id = EXCLUDED.subscription_id,
  subscription_name = EXCLUDED.subscription_name,
  resource_group = EXCLUDED.resource_group,
  location = EXCLUDED.location,
  power_state = EXCLUDED.power_state,
  provisioning_state = EXCLUDED.provisioning_state,
  created_at = EXCLUDED.created_at,
  tags = EXCLUDED.tags,
  properties_blob = EXCLUDED.properties_blob,
  still_exists = true,
  last_seen_at = NOW(),
  last_synced_at = NOW()
`;

const BATCH_SIZE = 100;

/**
 * Upserts rows in batches of 100. Each batch runs in its own transaction:
 * on error the batch is rolled back, logged, and skipped (does not abort the run).
 * Returns the total count of rows successfully upserted.
 */
export async function upsertBatch(client: Client, rows: InventoryRow[]): Promise<number> {
  let totalUpserted = 0;

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    try {
      await client.query('BEGIN');
      for (const row of batch) {
        // Normalizamos resource_id a lowercase ANTES del UPSERT por dos
        // razones:
        // 1. Azure Resource Graph devuelve los IDs en case original (mixed),
        //    y Postgres `text` PK es case-sensitive. Sin esta normalización,
        //    cualquier variación de case entre syncs crea filas duplicadas
        //    (bug visto 2026-06-09 con AZ-VM-ZABBIX-EASTUS2-01 mostrándose
        //    dos veces — una alive, otra gris/soft-deleted).
        // 2. silver_focus_cost almacena ResourceId en lowercase, así que el
        //    JOIN con costo se simplifica: drop el `LOWER(ResourceId)` runtime
        //    de inventory queries.ts, usa el índice nativo del PK.
        await client.query(UPSERT_SQL, [
          row.resource_id.toLowerCase(),
          row.name,
          row.type,
          row.sku,
          row.subscription_id,
          row.subscription_name,
          row.resource_group,
          row.location,
          row.power_state,
          row.provisioning_state,
          row.created_at,
          JSON.stringify(row.tags ?? {}),
          row.properties_blob ? JSON.stringify(row.properties_blob) : null,
        ]);
      }
      await client.query('COMMIT');
      totalUpserted += batch.length;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {
        /* swallow rollback failures — we're already in error path */
      });
      console.error(
        `[postgres] batch ${i / BATCH_SIZE} failed (${batch.length} rows) — skipping:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  return totalUpserted;
}

/**
 * Soft-deletes resources that were not touched in the current sync.
 * Marks still_exists=false on rows where last_synced_at predates batchStartTime.
 * Returns the number of rows soft-deleted.
 */
export async function softDeleteStale(client: Client, batchStartTime: Date): Promise<number> {
  const result = await client.query(
    `UPDATE azure_inventory
        SET still_exists = false,
            last_synced_at = NOW()
      WHERE tenant_id = 'TI724'
        AND still_exists = true
        AND last_synced_at < $1`,
    [batchStartTime],
  );
  return result.rowCount ?? 0;
}
