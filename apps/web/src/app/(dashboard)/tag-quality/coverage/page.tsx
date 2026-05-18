import { Suspense } from 'react';
import { getTagQualityOverview } from '@/server/services/tag-quality';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { BarListCard } from '@/components/charts/bar-list';
import { DataTableCard } from '@/components/charts/data-table';
import { DEFAULT_TAG_KEY_CANONICAL } from '@/lib/config/tags';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { TagQualityControls } from '@/components/tag-quality/tag-quality-controls';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TagQualityCoveragePage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const tagKey = (Array.isArray(sp.tag) ? sp.tag[0] : sp.tag) ?? DEFAULT_TAG_KEY_CANONICAL;
  const data = await getTagQualityOverview(tagKey, filters);
  const fmt = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: filters.cur || 'USD',
    maximumFractionDigits: 0,
  });

  const sortedByService = [...data.coverage.byService].sort(
    (a, b) => a.coveragePct - b.coveragePct,
  );

  const detail = [...data.coverage.byService]
    .sort((a, b) => b.untaggedCost - a.untaggedCost)
    .map((r) => ({
      service_category: r.service_category,
      coverage_fmt: `${r.coveragePct.toFixed(1)}%`,
      untagged_fmt: fmt.format(r.untaggedCost),
    }));

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <PageControlBar>
          <TagQualityControls />
        </PageControlBar>
      </Suspense>

      <BarListCard
        title="Cobertura por categoría de servicio (% de costo)"
        data={sortedByService.map((s) => ({ name: s.service_category, value: s.coveragePct }))}
        formatter="percent"
      />

      <DataTableCard
        title="Detalle: $ unallocated por categoría (Pareto)"
        data={detail}
        columns={[
          { key: 'service_category', header: 'Categoría' },
          { key: 'coverage_fmt', header: 'Cobertura %', align: 'right' },
          { key: 'untagged_fmt', header: '$ untagged', align: 'right' },
        ]}
      />
    </div>
  );
}
