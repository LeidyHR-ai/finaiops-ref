import { Suspense } from 'react';
import { getOverviewData } from '@/server/services/overview';
import { type StackBy } from '@/server/services/trends';
import { appendGlobalFilters, parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import {
  endOfYesterdayInTenantTz,
  firstOfMonthInTenantTz,
  isoDate,
  lastDayOfMonthInTenantTz,
  todayInTenantTz,
} from '@/lib/util/sql-dates';
import { KpiTile } from '@/components/charts/kpi-tile';
import { AreaChartCard } from '@/components/charts/area-chart';
import { BarListCard } from '@/components/charts/bar-list';
import { DataFreshnessBadge } from '@/components/layout/data-freshness-badge';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { OverviewControls } from '@/components/overview/overview-controls';

const VALID_STACK: StackBy[] = [
  'service_category',
  'service_name',
  'sub_account_name',
  'region',
  'charge_category',
];

const STACK_LABEL: Record<StackBy, string> = {
  service_category: 'Service Category',
  service_name: 'Service Name',
  sub_account_name: 'Subscription',
  region: 'Region',
  charge_category: 'Charge Category',
};

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// Wrappers tenant-tz aware. Antes computaban en UTC, lo que provocaba que
// la detección `isCurrentMonth` fallara para usuarios cerca de la frontera
// del día UTC (e.g., Bogota 22:00 = UTC 03:00 día siguiente).
const currentMonthStart = firstOfMonthInTenantTz;
const currentMonthEnd = lastDayOfMonthInTenantTz;

export default async function OverviewPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const stackRaw = (Array.isArray(sp.stack) ? sp.stack[0] : sp.stack) as string | undefined;
  const stackBy: StackBy = (VALID_STACK as string[]).includes(stackRaw ?? '')
    ? (stackRaw as StackBy)
    : 'service_category';
  const data = await getOverviewData(filters, stackBy);
  const hasDateRange = Boolean(filters.from || filters.to);
  // `isCurrentMonth` se activa cuando los filtros equivalen al preset
  // "Mes actual" desde la perspectiva del tenant. `to` aceptable: ayer
  // (preset actual), hoy (URLs legacy de antes del fix tz), o último
  // día del mes (filtro manual extendido). Todo en hora del tenant.
  const isCurrentMonth =
    !hasDateRange ||
    (filters.from !== null &&
      filters.to !== null &&
      isoDate(filters.from) === isoDate(currentMonthStart()) &&
      [
        isoDate(endOfYesterdayInTenantTz()),
        isoDate(todayInTenantTz()),
        isoDate(currentMonthEnd()),
      ].includes(isoDate(filters.to)));
  const totalLabel = isCurrentMonth ? 'Total mes' : 'Total del período';
  const comparisonLabel = isCurrentMonth ? 'vs mes anterior' : 'vs período anterior';
  const anomaliesLabel = hasDateRange ? 'Anomalías del período' : 'Anomalías últimos 7d';
  const stackLabel = STACK_LABEL[stackBy];
  const dailyTitle = hasDateRange
    ? `Gasto diario del período — apilado por ${stackLabel}`
    : `Gasto diario últimos 90 días — apilado por ${stackLabel}`;
  const topServicesTitle = isCurrentMonth
    ? 'Top 10 servicios del mes'
    : 'Top 10 servicios del período';

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: filters.cur || 'USD',
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Overview</h1>
        <DataFreshnessBadge />
      </div>
      <Suspense
        fallback={
          <div className="bg-card flex flex-wrap items-end gap-3 rounded-md border p-3">
            <Skeleton className="h-9 w-56" />
            <div className="flex flex-col gap-1">
              <Skeleton className="h-3 w-8" />
              <Skeleton className="h-9 w-40" />
            </div>
            <div className="flex flex-col gap-1">
              <Skeleton className="h-3 w-10" />
              <Skeleton className="h-7 w-44" />
            </div>
          </div>
        }
      >
        <PageControlBar>
          <OverviewControls />
        </PageControlBar>
      </Suspense>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <KpiTile
          label={totalLabel}
          value={fmt(data.mom.current)}
          href={appendGlobalFilters('/trends', filters)}
        />
        <KpiTile
          label={comparisonLabel}
          value={`${data.mom.deltaPct >= 0 ? '+' : ''}${data.mom.deltaPct.toFixed(1)}%`}
          delta={{
            value: fmt(Math.abs(data.mom.current - data.mom.previous)),
            direction: data.mom.deltaPct >= 0 ? 'up' : 'down',
            tone: data.mom.deltaPct < 0 ? 'good' : 'bad',
          }}
          href={appendGlobalFilters('/trends', filters)}
          hint="Variación porcentual del costo del período actual vs el mismo período del mes anterior. Verde = bajaste (good); rojo = subiste (bad)."
        />
        <KpiTile
          label={anomaliesLabel}
          value={String(data.anomaliesCount)}
          href={appendGlobalFilters('/anomalies', filters)}
          hint="Cargos diarios con z-score ≥ 2 vs su baseline (gasto diario promedio del último mes por servicio × subscription). Indica gasto inusual que merece revisión."
        />
        <KpiTile
          label="Cobertura tags (App)"
          value={`${data.coveragePct.toFixed(1)}%`}
          href={appendGlobalFilters('/tag-quality/overview', filters)}
          hint="% del costo cuyos recursos tienen un tag de aplicación definido (Application_Service). Habilita allocation por aplicación/cliente. Meta interna: ≥80%."
        />
      </div>

      <AreaChartCard
        title={dailyTitle}
        subtitle={isCurrentMonth ? 'Último día parcial hasta el cierre 10:00 UTC' : undefined}
        data={data.dailySeries}
        index="period"
        categories={data.dailyCategories}
        currency={filters.cur || 'USD'}
      />

      <BarListCard
        title={topServicesTitle}
        data={data.topServices.map((s) => ({ name: s.service_name, value: s.total }))}
        currency={filters.cur || 'USD'}
      />
    </div>
  );
}
