import { type GlobalFilters, DEFAULT_CURRENCY, isSupportedCurrency } from './global';

export type SearchParamsRaw = Record<string, string | string[] | undefined>;

function pickFirst(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function parseValidDate(s: string | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseGlobalFiltersFromSearchParams(sp: SearchParamsRaw): GlobalFilters {
  const subs = pickFirst(sp.subs)?.split(',').filter(Boolean) ?? [];
  const from = parseValidDate(pickFirst(sp.from));
  const to = parseValidDate(pickFirst(sp.to));
  const curRaw = pickFirst(sp.cur);
  const cur = isSupportedCurrency(curRaw) ? curRaw : DEFAULT_CURRENCY;
  return { subs, from, to, cur };
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function appendGlobalFilters(path: string, f: GlobalFilters): string {
  const params = new URLSearchParams();
  if (f.subs.length > 0) params.set('subs', f.subs.join(','));
  if (f.from) params.set('from', isoDate(f.from));
  if (f.to) params.set('to', isoDate(f.to));
  if (f.cur && f.cur !== DEFAULT_CURRENCY) params.set('cur', f.cur);
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}
