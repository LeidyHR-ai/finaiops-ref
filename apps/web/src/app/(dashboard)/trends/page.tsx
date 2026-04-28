import { getTrendSeries, type Granularity, type StackBy } from '@/server/services/trends';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { AreaChartCard } from '@/components/charts/area-chart';
import { LineChartCard } from '@/components/charts/line-chart';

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

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: filters.cur || 'USD',
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-semibold">Cost Trends</h1>
        <div className="text-muted-foreground text-xs">
          Granularidad: <strong>{granularity}</strong> · Stack: <strong>{stackBy}</strong>
        </div>
      </div>

      <AreaChartCard
        title={`Gasto ${granularity} apilado por ${stackBy}`}
        data={rows}
        index="period"
        categories={categories}
        valueFormatter={fmt}
        height={380}
      />

      <LineChartCard
        title="Tendencia (líneas no apiladas)"
        data={rows}
        index="period"
        categories={categories}
        valueFormatter={fmt}
        height={300}
      />
    </div>
  );
}
