import { Suspense } from 'react';
import { getTrendSeries, type Granularity, type StackBy } from '@/server/services/trends';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { AreaChartCard } from '@/components/charts/area-chart';
import { LineChartCard } from '@/components/charts/line-chart';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { TrendsControls } from '@/components/trends/trends-controls';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const VALID_GRAN: Granularity[] = ['day', 'week', 'month'];
const VALID_STACK: StackBy[] = [
  'service_category',
  'service_name',
  'sub_account_name',
  'region',
  'charge_category',
];

export default async function TrendsPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);

  const granRaw = (Array.isArray(sp.gran) ? sp.gran[0] : sp.gran) as string | undefined;
  const stackRaw = (Array.isArray(sp.stack) ? sp.stack[0] : sp.stack) as string | undefined;
  const granularity: Granularity = (VALID_GRAN as string[]).includes(granRaw ?? '')
    ? (granRaw as Granularity)
    : 'day';
  const stackBy: StackBy = (VALID_STACK as string[]).includes(stackRaw ?? '')
    ? (stackRaw as StackBy)
    : 'service_category';

  const { rows, categories } = await getTrendSeries(filters, granularity, stackBy);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Cost Trends</h1>
      <Suspense fallback={null}>
        <PageControlBar>
          <TrendsControls />
        </PageControlBar>
      </Suspense>

      <AreaChartCard
        title={`Gasto ${granularity} apilado por ${stackBy}`}
        data={rows}
        index="period"
        categories={categories}
        currency={filters.cur || 'USD'}
        height={380}
      />

      <LineChartCard
        title="Tendencia (líneas no apiladas)"
        data={rows}
        index="period"
        categories={categories}
        currency={filters.cur || 'USD'}
        height={300}
      />
    </div>
  );
}
