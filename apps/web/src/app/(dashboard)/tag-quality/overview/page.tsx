import { Suspense } from 'react';
import { getTagQualityOverview } from '@/server/services/tag-quality';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { KpiTile } from '@/components/charts/kpi-tile';
import { Card } from '@/components/ui/card';
import { DEFAULT_TAG_KEY_CANONICAL } from '@/lib/config/tags';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { TagQualityControls } from '@/components/tag-quality/tag-quality-controls';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TagQualityOverviewPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const tagKey = (Array.isArray(sp.tag) ? sp.tag[0] : sp.tag) ?? DEFAULT_TAG_KEY_CANONICAL;
  const data = await getTagQualityOverview(tagKey, filters);
  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: filters.cur || 'USD',
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <PageControlBar>
          <TagQualityControls />
        </PageControlBar>
      </Suspense>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
        <KpiTile label="Tag Quality Score" value={`${data.score}/100`} />
        <KpiTile label="Cobertura por costo" value={`${data.coverage.byCost.toFixed(1)}%`} />
        <KpiTile
          label="Cobertura por recursos"
          value={`${data.coverage.byResources.toFixed(1)}%`}
        />
        <KpiTile label="Variaciones detectadas" value={String(data.preClusters.length)} />
        <KpiTile label="$ unallocated" value={fmt(data.totalUntaggedCost)} />
      </div>

      <Card className="p-4">
        <h3 className="mb-3 text-sm font-medium">Quick wins</h3>
        {data.preClusters.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Sin variaciones detectadas. La consistencia de la tag <strong>{tagKey}</strong> es
            buena.
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.preClusters.slice(0, 3).map((c, i) => (
              <li key={i} className="rounded border p-3">
                <div className="font-medium">
                  Consolidar {c.members.length} variaciones detectadas
                </div>
                <div className="text-muted-foreground text-xs">
                  Variants: {c.members.map((m) => `"${m.value}"`).join(', ')} · Impacto:{' '}
                  {fmt(
                    c.members.reduce((a, b) => a + b.cost, 0) -
                      Math.max(...c.members.map((m) => m.cost)),
                  )}
                  /mes
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {data.sprawl && (
        <Card className="border-amber-300 bg-amber-50 p-4 dark:bg-amber-950/30">
          <h3 className="mb-2 text-sm font-medium">⚠ Sprawl detectado</h3>
          <p className="text-sm">
            La tag <strong>{tagKey}</strong> tiene <strong>{data.sprawl.uniqueValues}</strong>{' '}
            valores únicos (umbral: {data.sprawl.threshold}).
          </p>
        </Card>
      )}
    </div>
  );
}
