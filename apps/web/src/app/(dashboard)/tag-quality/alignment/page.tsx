import { Suspense } from 'react';
import { getTagQualityOverview } from '@/server/services/tag-quality';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { DataTableCard } from '@/components/charts/data-table';
import { Card } from '@/components/ui/card';
import { DEFAULT_TAG_KEY_CANONICAL } from '@/lib/config/tags';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { TagQualityControls } from '@/components/tag-quality/tag-quality-controls';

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
  const tagKey = (Array.isArray(sp.tag) ? sp.tag[0] : sp.tag) ?? DEFAULT_TAG_KEY_CANONICAL;
  const data = await getTagQualityOverview(tagKey, filters);
  const fmt = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: filters.cur || 'USD',
    maximumFractionDigits: 0,
  });

  const specificityRows = data.specificity.map((r) => ({
    tag_value: r.tag_value,
    reason_label: REASON_LABEL[r.reason] ?? r.reason,
    resources_fmt: String(r.resources),
    cost_fmt: fmt.format(r.cost),
  }));

  const namingRows = data.naming.slice(0, 50).map((r) => ({
    tag_value: r.tag_value,
    pattern: r.pattern,
    cost_fmt: fmt.format(r.cost),
  }));

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <PageControlBar>
          <TagQualityControls />
        </PageControlBar>
      </Suspense>

      <DataTableCard
        title={`Valores placeholder/genéricos (${data.specificity.length})`}
        data={specificityRows}
        columns={[
          { key: 'tag_value', header: 'Valor' },
          { key: 'reason_label', header: 'Motivo' },
          { key: 'resources_fmt', header: '# recursos', align: 'right' },
          { key: 'cost_fmt', header: 'Costo', align: 'right' },
        ]}
      />

      <DataTableCard
        title={`Violaciones de convención de nombres (${data.naming.length})`}
        data={namingRows}
        columns={[
          { key: 'tag_value', header: 'Valor' },
          { key: 'pattern', header: 'Patrón esperado' },
          { key: 'cost_fmt', header: 'Costo', align: 'right' },
        ]}
      />

      {data.sprawl && (
        <Card className="border-amber-300 bg-amber-50 p-4 dark:bg-amber-950/30">
          <h3 className="mb-2 text-sm font-medium">⚠ Alerta de sprawl</h3>
          <p className="text-sm">
            <strong>{data.sprawl.uniqueValues}</strong> valores únicos para{' '}
            <strong>{tagKey}</strong> (umbral {data.sprawl.threshold}). Top-10 representan{' '}
            {fmt.format(data.sprawl.topConcentration.top10Cost)} de{' '}
            {fmt.format(data.sprawl.topConcentration.totalCost)} totales.
          </p>
        </Card>
      )}
    </div>
  );
}
