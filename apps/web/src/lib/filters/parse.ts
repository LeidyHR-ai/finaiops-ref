import type { GlobalFilters } from './global';

export type SearchParamsRaw = Record<string, string | string[] | undefined>;

export function parseGlobalFiltersFromSearchParams(sp: SearchParamsRaw): GlobalFilters {
  const get = (k: string) => (Array.isArray(sp[k]) ? sp[k]?.[0] : sp[k]) as string | undefined;
  const subs = get('subs')?.split(',').filter(Boolean) ?? [];
  const fromStr = get('from');
  const toStr = get('to');
  const from = fromStr ? new Date(fromStr) : null;
  const to = toStr ? new Date(toStr) : null;
  const cur = get('cur') ?? 'USD';
  return { subs, from, to, cur };
}
