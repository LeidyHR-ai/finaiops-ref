import { getSpendingByTag } from '@/server/services/spending';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { TreemapCard } from '@/components/charts/treemap';
import { DataTableCard } from '@/components/charts/data-table';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const VALID_VIEWS = ['Application', 'Environment'];

export default async function SpendingPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const viewRaw = (Array.isArray(sp.view) ? sp.view[0] : sp.view) as string | undefined;
  const tagKey = VALID_VIEWS.includes(viewRaw ?? '') ? viewRaw! : 'Application';

  const rows = await getSpendingByTag(filters, tagKey);

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: filters.cur || 'USD',
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-semibold">Spending by App / Team</h1>
        <div className="text-muted-foreground text-xs">
          Vista: <strong>{tagKey}</strong>
        </div>
      </div>

      <TreemapCard
        title={`Gasto del mes en curso por ${tagKey}`}
        data={rows.map((r) => ({ name: r.tag_value, size: r.cost }))}
        valueFormatter={fmt}
      />

      <DataTableCard
        title="Detalle"
        data={rows}
        columns={[
          { key: 'tag_value', header: tagKey },
          { key: 'cost', header: 'Mes en curso', align: 'right', render: (r) => fmt(r.cost) },
          {
            key: 'prev_cost',
            header: 'Mes anterior',
            align: 'right',
            render: (r) => fmt(r.prev_cost),
          },
          {
            key: 'delta_pct',
            header: 'Δ %',
            align: 'right',
            render: (r) =>
              r.delta_pct === null
                ? '—'
                : `${r.delta_pct > 0 ? '+' : ''}${r.delta_pct.toFixed(1)}%`,
          },
          {
            key: 'resources',
            header: '# recursos',
            align: 'right',
            render: (r) => String(r.resources),
          },
        ]}
      />
    </div>
  );
}
