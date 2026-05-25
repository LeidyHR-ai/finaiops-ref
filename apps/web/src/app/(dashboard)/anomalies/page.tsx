import { Suspense } from 'react';
import { getAnomaliesData } from '@/server/services/anomalies';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { DataTableCard } from '@/components/charts/data-table';
import type { Severity } from '@/lib/fabric/queries/anomalies';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { AnomaliesControls } from '@/components/anomalies/anomalies-controls';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

interface AnomalyDisplayRow extends Record<string, string> {
  date: string;
  sub: string;
  service: string;
  cost_fmt: string;
  baseline_fmt: string;
  z_fmt: string;
  severity_label: string;
}

export default async function AnomaliesPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);

  const sevRaw = (Array.isArray(sp.sev) ? sp.sev[0] : sp.sev) as string | undefined;
  const severities = sevRaw
    ? (sevRaw.split(',').filter((s) => ['low', 'medium', 'high'].includes(s)) as Severity[])
    : (['high', 'medium'] as Severity[]);

  const rows = await getAnomaliesData(filters, { severities });
  const fmt = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: filters.cur || 'USD',
    maximumFractionDigits: 0,
  });

  const display: AnomalyDisplayRow[] = rows.map((r) => ({
    date: new Date(r.charge_period_start).toISOString().slice(0, 10),
    sub: r.sub_account_name,
    service: r.service_name,
    cost_fmt: fmt.format(r.billed_cost),
    baseline_fmt: fmt.format(r.baseline_30d),
    z_fmt: r.z_score.toFixed(2),
    severity_label: r.severity.toUpperCase(),
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Anomalías</h1>
      <Suspense fallback={null}>
        <PageControlBar>
          <AnomaliesControls />
        </PageControlBar>
      </Suspense>

      <DataTableCard
        title={`${rows.length} anomalías detectadas`}
        data={display}
        columns={[
          { key: 'date', header: 'Fecha' },
          { key: 'sub', header: 'Sub' },
          { key: 'service', header: 'Servicio' },
          { key: 'cost_fmt', header: 'Costo', align: 'right' },
          { key: 'baseline_fmt', header: 'Baseline 30d', align: 'right' },
          { key: 'z_fmt', header: 'z-score', align: 'right' },
          { key: 'severity_label', header: 'Severidad' },
        ]}
      />
    </div>
  );
}
