import Link from 'next/link';
import type { ReactNode } from 'react';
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

interface AnomalyDisplayRow {
  dates: string;
  sub: string;
  // Pre-renderizado como <Link> en el server (ReactNode, no callback) para
  // que cruce el boundary RSC sin caer en el "Functions cannot be passed".
  service: ReactNode;
  cost_fmt: string;
  baseline_fmt: string;
  impact_fmt: string;
  z_fmt: string;
  desviation_label: string;
  [key: string]: ReactNode;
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
//
// Contexto: el `from` retrocede 14 días antes del event_start para que el
// baseline previo sea visible en el chart. Sin esto, el Explorer sólo
// mostraba los días del evento y todas las barras se veían iguales — el
// cambio de tendencia desaparecía. 14 días = ~mismo rango con el que un
// FinOps lead reconoce el patrón a ojo.
const CONTEXT_DAYS_BEFORE_EVENT = 14;
function explorerHref(e: AnomalyEventDisplay): string {
  const params = new URLSearchParams();
  const contextStart = new Date(e.event_start);
  contextStart.setUTCDate(contextStart.getUTCDate() - CONTEXT_DAYS_BEFORE_EVENT);
  params.set('from', isoDay(contextStart));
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
      service: (
        <Link href={explorerHref(e)} className="text-primary underline-offset-2 hover:underline">
          {e.service_name}
        </Link>
      ),
      cost_fmt: fmt.format(e.total_cost),
      baseline_fmt: fmt.format(e.avg_baseline),
      impact_fmt: fmt.format(e.total_impact),
      z_fmt: e.max_abs_z.toFixed(2),
      desviation_label: SEVERITY_COPY[e.severity],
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
          { key: 'service', header: 'Servicio' },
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
