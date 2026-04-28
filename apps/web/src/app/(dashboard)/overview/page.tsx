import { getOverviewData } from '@/server/services/overview';
import { appendGlobalFilters, parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { KpiTile } from '@/components/charts/kpi-tile';
import { AreaChartCard } from '@/components/charts/area-chart';
import { BarListCard } from '@/components/charts/bar-list';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function OverviewPage({ searchParams }: PageProps) {
  const filters = parseGlobalFiltersFromSearchParams(await searchParams);
  const data = await getOverviewData(filters);

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: filters.cur || 'USD',
      maximumFractionDigits: 0,
    }).format(n);

  const stackKeys = Array.from(
    new Set(data.dailySeries.flatMap((row) => Object.keys(row).filter((k) => k !== 'day'))),
  ).slice(0, 6);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Overview</h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <KpiTile
          label="Total mes"
          value={fmt(data.mom.current)}
          href={appendGlobalFilters('/trends', filters)}
        />
        <KpiTile
          label="vs mes anterior"
          value={`${data.mom.deltaPct >= 0 ? '+' : ''}${data.mom.deltaPct.toFixed(1)}%`}
          delta={{
            value: fmt(Math.abs(data.mom.current - data.mom.previous)),
            direction: data.mom.deltaPct >= 0 ? 'up' : 'down',
            tone: data.mom.deltaPct < 0 ? 'good' : 'bad',
          }}
          href={appendGlobalFilters('/trends', filters)}
        />
        <KpiTile
          label="Anomalías últimos 7d"
          value={String(data.anomaliesCount)}
          href={appendGlobalFilters('/anomalies', filters)}
        />
        <KpiTile
          label="Cobertura tags (App)"
          value={`${data.coveragePct.toFixed(1)}%`}
          href={appendGlobalFilters('/tag-quality/overview', filters)}
        />
      </div>

      <AreaChartCard
        title="Gasto diario últimos 90 días — apilado por categoría"
        data={data.dailySeries}
        index="day"
        categories={stackKeys}
        currency={filters.cur || 'USD'}
      />

      <BarListCard
        title="Top 10 servicios del mes"
        data={data.topServices.map((s) => ({ name: s.service_name, value: s.total }))}
        currency={filters.cur || 'USD'}
      />
    </div>
  );
}
