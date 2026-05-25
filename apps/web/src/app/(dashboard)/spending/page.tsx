import { Suspense } from 'react';
import { getSpendingByTag } from '@/server/services/spending';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { TreemapCard } from '@/components/charts/treemap';
import { DataTableCard } from '@/components/charts/data-table';
import { DEFAULT_TAG_KEY_CANONICAL } from '@/lib/config/tags';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { SpendingControls } from '@/components/spending/spending-controls';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const VALID_VIEWS = ['Application_Service', 'Environment'];

export default async function SpendingPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const viewRaw = (Array.isArray(sp.view) ? sp.view[0] : sp.view) as string | undefined;
  const tagKey = VALID_VIEWS.includes(viewRaw ?? '') ? viewRaw! : DEFAULT_TAG_KEY_CANONICAL;

  const rows = await getSpendingByTag(filters, tagKey);
  const hasDateRange = Boolean(filters.from || filters.to);
  const currentPeriodLabel = hasDateRange ? 'Período' : 'Mes en curso';
  const previousPeriodLabel = hasDateRange ? 'Período anterior' : 'Mes anterior';
  const fmt = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: filters.cur || 'USD',
    maximumFractionDigits: 0,
  });

  const display = rows.map((r) => ({
    tag_value: r.tag_value,
    cost_fmt: fmt.format(r.cost),
    prev_cost_fmt: fmt.format(r.prev_cost),
    delta_fmt:
      r.delta_pct === null ? '—' : `${r.delta_pct > 0 ? '+' : ''}${r.delta_pct.toFixed(1)}%`,
    resources_fmt: String(r.resources),
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Gasto por App / Equipo</h1>
      <Suspense fallback={null}>
        <PageControlBar>
          <SpendingControls />
        </PageControlBar>
      </Suspense>

      <TreemapCard
        title={`Gasto ${hasDateRange ? 'del período' : 'del mes en curso'} por ${tagKey}`}
        data={rows.map((r) => ({ name: r.tag_value, size: r.cost }))}
        currency={filters.cur || 'USD'}
      />

      <DataTableCard
        title="Detalle"
        data={display}
        columns={[
          { key: 'tag_value', header: tagKey },
          { key: 'cost_fmt', header: currentPeriodLabel, align: 'right' },
          { key: 'prev_cost_fmt', header: previousPeriodLabel, align: 'right' },
          { key: 'delta_fmt', header: 'Δ %', align: 'right' },
          { key: 'resources_fmt', header: '# recursos', align: 'right' },
        ]}
      />
    </div>
  );
}
