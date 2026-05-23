import { type GlobalFilters, DEFAULT_CURRENCY, isSupportedCurrency } from './global';
import { isoDate, endOfYesterdayUtc, firstOfMonth } from '@/lib/util/sql-dates';

export type SearchParamsRaw = Record<string, string | string[] | undefined>;

function pickFirst(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function parseValidDate(s: string | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Default coherente con el dropdown del PageControlBar (preset 'current_month'):
// primer día del mes UTC → ayer UTC. El upper bound es ayer (D-1, no hoy)
// porque Azure Cost Management produce D-0 progresivamente durante 12h
// post-cierre; incluir hoy en una gráfica mostraba una caída visual
// engañosa a casi-cero en la última barra. Edge case: el día 1 del mes
// el rango queda from > to (mes en curso aún sin D-1 disponible) y los
// servicios SQL devuelven 0 rows hasta las ~06 UTC del día 2 — aceptado
// como trade-off mínimo del approach.
function currentMonthRange(): { from: Date; to: Date } {
  return {
    from: firstOfMonth(),
    to: endOfYesterdayUtc(),
  };
}

export function parseGlobalFiltersFromSearchParams(sp: SearchParamsRaw): GlobalFilters {
  const subs = pickFirst(sp.subs)?.split(',').filter(Boolean) ?? [];
  const fromRaw = parseValidDate(pickFirst(sp.from));
  const toRaw = parseValidDate(pickFirst(sp.to));
  const defaults = !fromRaw && !toRaw ? currentMonthRange() : null;
  const from = fromRaw ?? defaults?.from ?? null;
  const to = toRaw ?? defaults?.to ?? null;
  const curRaw = pickFirst(sp.cur);
  const cur = isSupportedCurrency(curRaw) ? curRaw : DEFAULT_CURRENCY;
  return { subs, from, to, cur };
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
