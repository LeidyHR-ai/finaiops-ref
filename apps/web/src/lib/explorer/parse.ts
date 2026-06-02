import type { ExplorerFilter, Granularity, Metric, ExplorerQuery } from './types';
import { isFocusColumn } from './focus-columns';
import { currentMonthRange } from '@/lib/filters/parse';

export type ExplorerSearchParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function parseDate(s: string | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Límites defensivos contra URLs malformadas que podrían generar SQL gigante,
// parseo de JSON pesado o DoS. Cifras conservadoras — TI724 prod usa <5
// filtros, <50 values cada uno, strings <100 chars.
const MAX_FILTERS = 20;
const MAX_VALUES_PER_FILTER = 200;
const MAX_VALUE_LENGTH = 256;

// Exportado para que /api/explorer/dimensions y /api/explorer/export usen
// la misma validación/caps que parseExplorerQuery — evita bypass del round 2.
export function safeFilters(s: string | undefined): ExplorerFilter[] {
  if (!s) return [];
  // Hard cap sobre el string del JSON antes de parsear para evitar bombs.
  if (s.length > 64 * 1024) return [];
  try {
    const arr = JSON.parse(s) as unknown;
    if (!Array.isArray(arr)) return [];
    const valid = arr.filter((f): f is ExplorerFilter => {
      if (typeof f !== 'object' || f === null) return false;
      const candidate = f as Partial<ExplorerFilter>;
      if (typeof candidate.column !== 'string') return false;
      if (!isFocusColumn(candidate.column)) return false;
      if (!Array.isArray(candidate.values)) return false;
      if (candidate.values.length === 0) return false;
      if (candidate.values.length > MAX_VALUES_PER_FILTER) return false;
      if (
        !candidate.values.every(
          (v) => typeof v === 'string' && v.length > 0 && v.length <= MAX_VALUE_LENGTH,
        )
      ) {
        return false;
      }
      return true;
    });
    return valid.slice(0, MAX_FILTERS);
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
  // Default = "Mes actual". Reusa currentMonthRange() del parser global
  // para compartir el fallback del día 1 del mes: si from > to (porque
  // hoy es 1 del mes y "ayer" cae en el mes anterior), cae al mes anterior
  // completo. Si el usuario pasó ?from/?to explícito en la URL, se respetan.
  //
  // Contrato Explorer: from y to NUNCA son null (a diferencia del parser
  // global, que respeta null cuando solo viene un lado). Cuando el caller
  // pasa uno solo, completamos el otro con el default natural del mes
  // actual para preservar el contrato downstream.
  const fromRaw = parseDate(first(sp.from));
  const toRaw = parseDate(first(sp.to));
  const range = currentMonthRange();
  const from = fromRaw ?? range.from;
  const to = toRaw ?? range.to;
  const granRaw = first(sp.gran);
  const granularity: Granularity = (['day', 'week', 'month'] as const).includes(
    granRaw as Granularity,
  )
    ? (granRaw as Granularity)
    : 'month';
  const metric: Metric = first(sp.metric) === 'BilledCost' ? 'BilledCost' : 'EffectiveCost';
  const gbRaw = first(sp.gb);
  // Tres estados distintos para groupBy:
  //   - gbRaw === undefined (no param en URL) → default 'SubAccountName'
  //   - gbRaw === '' (param presente, vacío)  → null (sin breakdown — el
  //     usuario eligió explícitamente "(ninguno)" en el select)
  //   - gbRaw cualquier otro                  → validar como FOCUS column;
  //     si no es válido, null (sin breakdown)
  const groupBy =
    gbRaw === undefined
      ? 'SubAccountName'
      : gbRaw === ''
        ? null
        : isFocusColumn(gbRaw)
          ? gbRaw
          : null;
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
