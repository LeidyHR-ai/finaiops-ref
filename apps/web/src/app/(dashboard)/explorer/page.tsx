import { Suspense } from 'react';
import { ControlBar } from '@/components/explorer/control-bar';
import { FilterPanel } from '@/components/explorer/filter-panel';
import { ExplorerStackedBar } from '@/components/explorer/stacked-bar-chart';
import { ExplorerPivotTable } from '@/components/explorer/pivot-table';
import { TagsMonthlyBanner } from '@/components/explorer/tags-monthly-banner';
import {
  runExplorerQuery,
  pivotForChart,
  pivotForTable,
  capTopCategories,
} from '@/server/services/explorer';
import { parseExplorerQuery } from '@/lib/explorer/parse';
import { findColumn } from '@/lib/explorer/focus-columns';
import type { ExplorerQuery } from '@/lib/explorer/types';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const DEFAULT_QUERY = (): ExplorerQuery => {
  const now = new Date();
  return {
    from: new Date(now.getTime() - 30 * 86_400_000),
    to: now,
    granularity: 'day',
    metric: 'EffectiveCost',
    groupBy: null,
    filters: [],
  };
};

export default async function ExplorerPage({ searchParams }: PageProps) {
  const sp = await searchParams;

  let query: ExplorerQuery;
  let parseError: string | null = null;
  try {
    query = parseExplorerQuery(sp);
  } catch (e) {
    parseError = (e as Error).message;
    query = DEFAULT_QUERY();
  }

  let result: Awaited<ReturnType<typeof runExplorerQuery>> = {
    rows: [],
    categories: [],
    tableUsed: 'silver_focus_cost',
    truncated: false,
  };
  let queryError: string | null = parseError;
  if (!parseError) {
    try {
      result = await runExplorerQuery(query);
    } catch (e) {
      queryError = (e as Error).message;
    }
  }

  const isTagsMonthlyError = queryError !== null && /Tags.*month|monthly/i.test(queryError);
  const capped = capTopCategories(result.rows, result.categories, 20);
  const chartData = pivotForChart(capped.rows, capped.categories);
  const tableData = pivotForTable(result.rows, result.categories);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Explorer</h1>
        <span className="text-muted-foreground text-xs">
          Origen: <strong>{result.tableUsed}</strong>
        </span>
      </div>
      <Suspense fallback={null}>
        <ControlBar />
      </Suspense>
      <div className="flex gap-4">
        <Suspense fallback={null}>
          <FilterPanel />
        </Suspense>
        <div className="flex-1 space-y-4">
          {isTagsMonthlyError && <TagsMonthlyBanner />}
          {queryError && !isTagsMonthlyError && (
            <div className="rounded-md border border-red-400 bg-red-50 px-3 py-2 text-xs text-red-900 dark:bg-red-950 dark:text-red-100">
              Error en la consulta: {queryError}
            </div>
          )}
          {result.truncated && (
            <div className="rounded-md border border-orange-400 bg-orange-50 px-3 py-2 text-xs text-orange-900 dark:bg-orange-950 dark:text-orange-100">
              Resultado truncado a 10 000 filas. <strong>Refina filtros o reduce el rango</strong>{' '}
              para evitar omisiones.
            </div>
          )}
          <ExplorerStackedBar
            title={`Costo ${query.granularity} apilado por ${query.groupBy ? (findColumn(query.groupBy)?.label ?? query.groupBy) : 'Total'}`}
            data={chartData}
            categories={capped.categories}
            currency="USD"
          />
          <ExplorerPivotTable rows={tableData} categories={result.categories} currency="USD" />
        </div>
      </div>
    </div>
  );
}
