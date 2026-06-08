import { Suspense } from 'react';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getInventoryRows, getInventoryLastSync } from '@/lib/inventory/queries';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { Skeleton } from '@/components/ui/skeleton';
import InventoryTable from './inventory-table';
import FreshnessBadge from './freshness-badge';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function InventarioPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const [allRows, lastSync] = await Promise.all([
    getInventoryRows('TI724'),
    getInventoryLastSync('TI724'),
  ]);

  // El filtro de subs viene del PageControlBar (canónico para overview/explorer/
  // trends/anomalies). filters.subs vacío = todas.
  //
  // FORMAT NORMALIZATION: /api/dimensions/subs retorna sub_account_id en
  // formato completo `/subscriptions/<guid>` (de sub-account-map.ts, mismo
  // formato que silver_focus_cost.SubAccountId). Pero
  // azure_inventory.subscription_id guarda solo el `<guid>` (lo que retorna
  // Resource Graph en su campo `subscriptionId`). Normalizamos quitando el
  // prefijo `/subscriptions/` antes de comparar.
  const subGuids = filters.subs.map((s) => s.replace(/^\/subscriptions\//, ''));
  const rows =
    subGuids.length === 0 ? allRows : allRows.filter((r) => subGuids.includes(r.subscriptionId));

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Inventario</h1>
        <FreshnessBadge lastSync={lastSync} resourceCount={rows.length} />
      </div>
      <Suspense
        fallback={
          <div className="bg-card flex flex-wrap items-end gap-3 rounded-md border p-3">
            <Skeleton className="h-9 w-56" />
            <div className="flex flex-col gap-1">
              <Skeleton className="h-3 w-8" />
              <Skeleton className="h-9 w-40" />
            </div>
          </div>
        }
      >
        <PageControlBar />
      </Suspense>
      <InventoryTable rows={rows} />
    </div>
  );
}
