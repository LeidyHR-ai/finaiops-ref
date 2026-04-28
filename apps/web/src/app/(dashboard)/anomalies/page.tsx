import { getAnomaliesData } from '@/server/services/anomalies';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { DataTableCard } from '@/components/charts/data-table';
import { Badge } from '@/components/ui/badge';
import type { Severity } from '@/lib/fabric/queries/anomalies';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const sevColor: Record<Severity, string> = {
  high: 'bg-red-500 text-white',
  medium: 'bg-amber-500 text-white',
  low: 'bg-zinc-300 text-zinc-800',
};

export default async function AnomaliesPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);

  const sevRaw = (Array.isArray(sp.sev) ? sp.sev[0] : sp.sev) as string | undefined;
  const severities = sevRaw
    ? (sevRaw.split(',').filter((s) => ['low', 'medium', 'high'].includes(s)) as Severity[])
    : (['high', 'medium'] as Severity[]);

  const rows = await getAnomaliesData(filters, { severities });

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: filters.cur || 'USD',
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-semibold">Anomalies</h1>
        <div className="text-muted-foreground text-xs">
          Severity filter: <strong>{severities.join(', ') || 'todas'}</strong>
        </div>
      </div>

      <DataTableCard
        title={`${rows.length} anomalías detectadas`}
        data={rows}
        columns={[
          {
            key: 'charge_period_start',
            header: 'Fecha',
            render: (r) => new Date(r.charge_period_start).toISOString().slice(0, 10),
          },
          { key: 'sub_account_name', header: 'Sub' },
          { key: 'service_name', header: 'Servicio' },
          {
            key: 'billed_cost',
            header: 'Costo',
            align: 'right',
            render: (r) => fmt(r.billed_cost),
          },
          {
            key: 'baseline_30d',
            header: 'Baseline 30d',
            align: 'right',
            render: (r) => fmt(r.baseline_30d),
          },
          {
            key: 'z_score',
            header: 'z-score',
            align: 'right',
            render: (r) => r.z_score.toFixed(2),
          },
          {
            key: 'severity',
            header: 'Severity',
            render: (r) => <Badge className={sevColor[r.severity]}>{r.severity}</Badge>,
          },
        ]}
      />
    </div>
  );
}
