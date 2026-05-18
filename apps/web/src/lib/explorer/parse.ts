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
        Array.isArray((f as ExplorerFilter).values),
    );
  } catch {
    return [];
  }
}

function parseSubs(raw: string | string[] | undefined): string[] {
  if (!raw) return [];
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (!s) return [];
  return s
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
}

export function parseExplorerQuery(sp: ExplorerSearchParams): ExplorerQuery {
  const now = new Date();
  // Default = "Mes actual" (primer día del mes UTC → hoy). Coincide con el
  // preset 'current_month' del DateRangeInline para que el dropdown arranque
  // matched cuando no hay ?from/?to en la URL.
  const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const from = parseDate(first(sp.from)) ?? defaultFrom;
  const to = parseDate(first(sp.to)) ?? now;
  const granRaw = first(sp.gran);
  const granularity: Granularity = (['day', 'week', 'month'] as const).includes(
    granRaw as Granularity,
  )
    ? (granRaw as Granularity)
    : 'month';
  const metric: Metric = first(sp.metric) === 'BilledCost' ? 'BilledCost' : 'EffectiveCost';
  const gbRaw = first(sp.gb);
  // Default groupBy = 'SubAccountName' para que el primer render muestre el
  // gasto del mes actual partido por subscription (no un agregado vacío).
  // Coordinado con use-explorer-state.ts.
  const groupBy = gbRaw ? (isFocusColumn(gbRaw) ? gbRaw : null) : 'SubAccountName';
  const filters = safeFilters(first(sp.filters));
  // Scope subs del PageControlBar (?subs=a,b,c) — se aplica como filter
  // implícito sobre SubAccountId. Si el FilterPanel ya tiene un filter
  // SubAccountId, los dos se interseccionan vía las dos cláusulas WHERE
  // que produce el SQL builder.
  const subs = parseSubs(sp.subs);
  if (subs.length > 0) {
    filters.push({ column: 'SubAccountId', values: subs });
  }
  return { from, to, granularity, metric, groupBy, filters };
}
