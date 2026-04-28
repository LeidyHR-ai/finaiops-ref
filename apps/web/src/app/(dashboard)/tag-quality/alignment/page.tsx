import { getTagQualityOverview } from '@/server/services/tag-quality';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { DataTableCard } from '@/components/charts/data-table';
import { Card } from '@/components/ui/card';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const REASON_LABEL: Record<string, string> = {
  placeholder: 'Placeholder',
  too_generic: 'Demasiado genérico',
  guid: 'GUID',
  single_char: '1 carácter',
  numeric_only: 'Solo números',
};

export default async function TagQualityAlignmentPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const tagKey = (Array.isArray(sp.tag) ? sp.tag[0] : sp.tag) ?? 'Application';
  const data = await getTagQualityOverview(tagKey, filters.subs);
  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: filters.cur || 'USD',
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="space-y-6">
      <p className="text-muted-foreground text-sm">
        Tag clave: <strong>{tagKey}</strong>
      </p>

      <DataTableCard
        title={`Valores placeholder/genéricos (${data.specificity.length})`}
        data={data.specificity}
        columns={[
          { key: 'tag_value', header: 'Valor' },
          { key: 'reason', header: 'Motivo', render: (r) => REASON_LABEL[r.reason] ?? r.reason },
          {
            key: 'resources',
            header: '# recursos',
            align: 'right',
            render: (r) => String(r.resources),
          },
          {
            key: 'cost',
            header: 'Costo',
            align: 'right',
            render: (r) => fmt(r.cost),
          },
        ]}
      />

      <DataTableCard
        title={`Naming convention violations (${data.naming.length})`}
        data={data.naming.slice(0, 50)}
        columns={[
          { key: 'tag_value', header: 'Valor' },
          { key: 'pattern', header: 'Pattern esperado' },
          {
            key: 'cost',
            header: 'Costo',
            align: 'right',
            render: (r) => fmt(r.cost),
          },
        ]}
      />

      {data.sprawl && (
        <Card className="border-amber-300 bg-amber-50 p-4 dark:bg-amber-950/30">
          <h3 className="mb-2 text-sm font-medium">⚠ Sprawl alert</h3>
          <p className="text-sm">
            <strong>{data.sprawl.uniqueValues}</strong> valores únicos para{' '}
            <strong>{tagKey}</strong> (umbral {data.sprawl.threshold}). Top-10 representan{' '}
            {fmt(data.sprawl.topConcentration.top10Cost)} de{' '}
            {fmt(data.sprawl.topConcentration.totalCost)} totales.
          </p>
        </Card>
      )}
    </div>
  );
}
