import { type GlobalFilters, DEFAULT_CURRENCY, isSupportedCurrency } from './global';
import {
  daysAgoInTenantTz,
  endOfYesterdayInTenantTz,
  firstOfMonthInTenantTz,
  isoDate,
} from '@/lib/util/sql-dates';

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
// primer día del mes en hora tenant → ayer en hora tenant. El upper bound
// es ayer (D-1, no hoy) porque Azure Cost Management produce D-0
// progresivamente durante 12h post-cierre; incluir hoy en una gráfica
// mostraba una caída visual engañosa a casi-cero en la última barra.
//
// Edge case del día 1 del mes (en tenant tz): from = "1 del mes en curso"
// > to = "último día del mes anterior" → SQL retornaría 0 rows en todas
// las pantallas y el cliente vería "sin datos" en todo el producto.
//
// Fallback: cuando from > to, retornar mes anterior pero recortado hasta
// D-2 (anteayer). El recorte a D-2 (y no al último día calendario del mes
// anterior) responde a un segundo bug observado upstream: Azure CM tiene
// latencias variables por categoría de servicio — verificado 2026-06-01
// con run manual del orchestrator + sanity:
//   - 31-may al 50.5% del baseline (AI/ML al 94%, resto al 4-22%)
//   - run manual no cambió silver (filas idénticas pre/post)
//   - confirmado: NO es timing del pipeline, es latencia upstream
//
// Cortar en D-2 garantiza que solo se muestren días con cobertura completa.
// Trade-off conocido: el cliente que abre el día 1 ve "1-may a 30-may"
// (no "1-may a 31-may"). Aceptable porque el día 31-may UPSTREAM está
// parcial y mostrarlo dibujaría la misma caída visual que estamos
// arreglando. Cuando llega D-1 del día 2 (~06 UTC), el cálculo natural
// reanuda sin intervención. Bug latente 2026-05-22 (commit `27b5b8a` lo
// dejó documentado como "aceptado") — manifestado 2026-06-01 al cliente
// TI724 ("no hay datos en todo el producto") y resuelto con este fallback.
//
// `now` parametrizable para que los tests puedan simular distintos días sin
// vi.setSystemTime — más simple y más determinístico que mock global de Date.
export function currentMonthRange(now: Date = new Date()): { from: Date; to: Date } {
  const from = firstOfMonthInTenantTz(now);
  const to = endOfYesterdayInTenantTz(now);
  if (from.getTime() > to.getTime()) {
    // Fallback D-2: anteayer en tenant tz es el último día con cobertura
    // upstream garantizada. firstOfMonth derivado de D-2 captura el mes
    // anterior correcto (en día 1, D-2 = penúltimo día del mes anterior).
    const dMinus2 = daysAgoInTenantTz(2, now);
    const firstOfPrev = new Date(Date.UTC(dMinus2.getUTCFullYear(), dMinus2.getUTCMonth(), 1));
    return { from: firstOfPrev, to: dMinus2 };
  }
  return { from, to };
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
