import type { Client } from 'pg';
import { fetchAllResources, fetchSubscriptionMap, type RawResource } from './resource-graph.js';
import { softDeleteStale, upsertBatch, type InventoryRow } from './postgres.js';

export interface SyncResult {
  upserted: number;
  softDeleted: number;
  durationMs: number;
  totalFetched: number;
}

/**
 * Orchestrates one full inventory sync cycle:
 *  1. Capture startTime (used later as the soft-delete watermark).
 *  2. Fetch subscriptions (id → name).
 *  3. Page through every resource visible to the identity.
 *  4. Enrich rows with subscription_name (fallback to id when missing).
 *  5. Upsert in batches of 100.
 *  6. Soft-delete any row whose last_synced_at predates startTime.
 */
export async function runSync(pgClient: Client, mgmtToken: string): Promise<SyncResult> {
  const startTime = new Date();

  console.log('[sync] fetching subscriptions');
  const subMap = await fetchSubscriptionMap(mgmtToken);
  console.log(`[sync] resolved ${subMap.size} subscription(s)`);

  console.log('[sync] fetching resources from Resource Graph');
  const rawResources: RawResource[] = await fetchAllResources(
    mgmtToken,
    (pageIndex, batchSize, totalSoFar) => {
      const PROGRESS_EVERY = 500;
      const prev = totalSoFar - batchSize;
      const crossedBoundary =
        Math.floor(totalSoFar / PROGRESS_EVERY) > Math.floor(prev / PROGRESS_EVERY);
      if (crossedBoundary || batchSize === 0) {
        console.log(`[sync] page ${pageIndex}: +${batchSize} rows (total ${totalSoFar})`);
      }
    },
  );
  console.log(`[sync] fetched ${rawResources.length} resources total`);

  const rows: InventoryRow[] = rawResources.map((r) => ({
    resource_id: r.resource_id,
    name: r.name,
    type: r.type,
    sku: r.sku,
    subscription_id: r.subscription_id,
    subscription_name: subMap.get(r.subscription_id) ?? r.subscription_id,
    resource_group: r.resource_group,
    location: r.location,
    power_state: r.power_state,
    provisioning_state: r.provisioning_state,
    created_at: r.created_at,
    tags: r.tags,
    properties_blob: r.properties_blob,
  }));

  console.log(`[sync] upserting ${rows.length} rows (batch size 100)`);
  const upserted = await upsertBatch(pgClient, rows);
  console.log(`[sync] upserted ${upserted} rows`);

  console.log('[sync] soft-deleting stale rows');
  const softDeleted = await softDeleteStale(pgClient, startTime);
  console.log(`[sync] soft-deleted ${softDeleted} rows`);

  const durationMs = Date.now() - startTime.getTime();
  return {
    upserted,
    softDeleted,
    durationMs,
    totalFetched: rawResources.length,
  };
}
