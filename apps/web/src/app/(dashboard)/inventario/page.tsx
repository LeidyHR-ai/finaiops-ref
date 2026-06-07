import { getInventoryRows, getInventoryLastSync } from '@/lib/inventory/queries';
import InventoryTable from './inventory-table';
import FreshnessBadge from './freshness-badge';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function InventarioPage({ searchParams }: PageProps) {
  await searchParams;
  const [rows, lastSync] = await Promise.all([
    getInventoryRows('TI724'),
    getInventoryLastSync('TI724'),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Inventario</h1>
        <FreshnessBadge lastSync={lastSync} resourceCount={rows.length} />
      </div>
      <InventoryTable rows={rows} />
    </div>
  );
}
