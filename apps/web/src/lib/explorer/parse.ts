import type { ExplorerFilter, Granularity, Metric, ExplorerQuery } from './types';
import { isFocusColumn } from './focus-columns';

export type ExplorerSearchParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function parseDate(s: string | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function safeFilters(s: string | undefined): ExplorerFilter[] {
  if (!s) return [];
  try {
    const arr = JSON.parse(s) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (f): f is ExplorerFilter =>
        typeof f === 'object' &&
        f !== null &&
        'column' in f &&
        typeof (f as ExplorerFilter).column === 'string' &&
        isFocusColumn((f as ExplorerFilter).column) &&
        Array.isArray((f as ExplorerFilter).values) &&
        (f as ExplorerFilter).values.length > 0,
    );
  } catch {
    return [];
  }
}

export function parseExplorerQuery(sp: ExplorerSearchParams): ExplorerQuery {
  const now = new Date();
  const defaultFrom = new Date(now.getTime() - 30 * 86_400_000);
  const from = parseDate(first(sp.from)) ?? defaultFrom;
  const to = parseDate(first(sp.to)) ?? now;
  const granRaw = first(sp.gran);
  const granularity: Granularity = (['day', 'week', 'month'] as const).includes(
    granRaw as Granularity,
  )
    ? (granRaw as Granularity)
    : 'day';
  const metric: Metric = first(sp.metric) === 'BilledCost' ? 'BilledCost' : 'EffectiveCost';
  const gbRaw = first(sp.gb);
  const groupBy = gbRaw && isFocusColumn(gbRaw) ? gbRaw : null;
  const filters = safeFilters(first(sp.filters));
  return { from, to, granularity, metric, groupBy, filters };
}
