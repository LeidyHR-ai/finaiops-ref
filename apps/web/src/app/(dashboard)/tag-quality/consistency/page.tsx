import { Suspense } from 'react';
import { getTagQualityOverview } from '@/server/services/tag-quality';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { Card } from '@/components/ui/card';
import { DataTableCard } from '@/components/charts/data-table';
import { DEFAULT_TAG_KEY_CANONICAL } from '@/lib/config/tags';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { TagQualityControls } from '@/components/tag-quality/tag-quality-controls';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TagQualityConsistencyPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const tagKey = (Array.isArray(sp.tag) ? sp.tag[0] : sp.tag) ?? DEFAULT_TAG_KEY_CANONICAL;
  const data = await getTagQualityOverview(tagKey, filters);
  const fmt = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: filters.cur || 'USD',
    maximumFractionDigits: 0,
  });

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <PageControlBar>
          <TagQualityControls />
        </PageControlBar>
      </Suspense>
      <p className="text-muted-foreground text-sm">
        {data.preClusters.length} clusters detectados por algoritmo. La validación con IA se ejecuta
        en la sección Plan IA.
      </p>

      {data.preClusters.length === 0 ? (
        <Card className="p-4">
          <p className="text-muted-foreground text-sm">
            Sin variaciones detectadas. La tag <strong>{tagKey}</strong> está consistente.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {data.preClusters.map((c, i) => {
            const sorted = [...c.members].sort((a, b) => b.cost - a.cost);
            const totalCost = sorted.reduce((a, b) => a + b.cost, 0);
            const proposedCanonical = sorted[0]!.value;
            const impact = totalCost - sorted[0]!.cost;
            const display = sorted.map((m) => ({
              value: m.value,
              resources_fmt: String(m.resources),
              cost_fmt: fmt.format(m.cost),
            }));
            return (
              <Card key={i} className="p-4">
                <div className="mb-3 flex items-baseline justify-between">
                  <h3 className="text-sm font-medium">{c.members.length} variaciones detectadas</h3>
                  <span className="text-muted-foreground text-xs">
                    Impacto estimado: <strong>{fmt.format(impact)}/mes</strong>
                  </span>
                </div>
                <p className="text-muted-foreground mb-3 text-xs">
                  Sugerido canonical: <strong>{proposedCanonical}</strong>
                </p>
                <DataTableCard
                  title=""
                  data={display}
                  columns={[
                    { key: 'value', header: 'Variant' },
                    { key: 'resources_fmt', header: '# recursos', align: 'right' },
                    { key: 'cost_fmt', header: 'Costo', align: 'right' },
                  ]}
                />
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
