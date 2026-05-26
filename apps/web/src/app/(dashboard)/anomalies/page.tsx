import Link from 'next/link';
import { Suspense } from 'react';
import { getAnomalyEventsData, type AnomalyEventDisplay } from '@/server/services/anomalies';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { DataTableCard } from '@/components/charts/data-table';
import type { Severity } from '@/lib/fabric/queries/anomalies';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { AnomaliesControls } from '@/components/anomalies/anomalies-controls';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

interface AnomalyDisplayRow extends Record<string, string> {
  dates: string;
  sub: string;
  service: string;
  cost_fmt: string;
  baseline_fmt: string;
  impact_fmt: string;
  z_fmt: string;
  desviation_label: string;
  explorer_href: string;
}

const SEVERITY_COPY: Record<Severity, string> = {
  high: 'Alto',
  medium: 'Medio',
  low: 'Bajo',
};

function isoDay(d: Date): string {
  return new Date(d).toISOString().slice(0, 10);
}

// Link a /explorer pre-filtrado por el evento: rango fechas + sub + servicio.
// El filtro de servicio va por `ServiceName` (FOCUS column) en el array
// `filters` JSON que parseExplorerQuery valida.
function explorerHref(e: AnomalyEventDisplay): string {
  const params = new URLSearchParams();
  params.set('from', isoDay(e.event_start));
  params.set('to', isoDay(e.event_end));
  params.set('gran', 'day');
  params.set('subs', e.sub_account_id);
  params.set('filters', JSON.stringify([{ column: 'ServiceName', values: [e.service_name] }]));
  return `/explorer?${params.toString()}`;
}

export default async function AnomaliesPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);

  const sevRaw = (Array.isArray(sp.sev) ? sp.sev[0] : sp.sev) as string | undefined;
  const severities = sevRaw
    ? (sevRaw.split(',').filter((s) => ['low', 'medium', 'high'].includes(s)) as Severity[])
    : undefined;

  const events = await getAnomalyEventsData(filters, { severities });
  const fmt = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: filters.cur || 'USD',
    maximumFractionDigits: 0,
  });

  const display: AnomalyDisplayRow[] = events.map((e) => {
    const start = isoDay(e.event_start);
    const end = isoDay(e.event_end);
    const dates = start === end ? start : `${start} → ${end} (${e.event_days} días)`;
    return {
      dates,
      sub: e.sub_account_name,
      service: e.service_name,
      cost_fmt: fmt.format(e.total_cost),
      baseline_fmt: fmt.format(e.avg_baseline),
      impact_fmt: fmt.format(e.total_impact),
      z_fmt: e.max_abs_z.toFixed(2),
      desviation_label: SEVERITY_COPY[e.severity],
      explorer_href: explorerHref(e),
    };
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Anomalías</h1>
      <Suspense fallback={null}>
        <PageControlBar>
          <AnomaliesControls />
        </PageControlBar>
      </Suspense>

      <DataTableCard
        title={`${events.length} eventos · ordenados por impacto`}
        data={display}
        columns={[
          { key: 'dates', header: 'Fechas' },
          { key: 'sub', header: 'Sub' },
          {
            key: 'service',
            header: 'Servicio',
            render: (row) => (
              <Link
                href={row.explorer_href}
                className="text-primary underline-offset-2 hover:underline"
              >
                {row.service}
              </Link>
            ),
          },
          { key: 'cost_fmt', header: 'Costo', align: 'right' },
          { key: 'baseline_fmt', header: 'Baseline 30d', align: 'right' },
          { key: 'impact_fmt', header: 'Impacto', align: 'right' },
          { key: 'z_fmt', header: 'z máx', align: 'right' },
          { key: 'desviation_label', header: 'Score de desvío' },
        ]}
      />
    </div>
  );
}
