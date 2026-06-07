// apps/web/src/server/services/tag-quality-evolution.ts
import {
  getMonthlyTagSpend,
  getDailyTagSpend,
  type TagSpendRow,
} from '@/lib/fabric/queries/tag-coverage-evolution';
import {
  bucketsForRange,
  periodLabel,
  type Granularity,
  type Range,
} from '@/lib/tag-quality/period-buckets';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';

export type Mode = 'agg' | 'per-sub';

export interface EvolutionParams {
  tenantId: string;
  granularity: Granularity;
  range: Range;
  selectedKey: string | null;
  mode: Mode;
  /** Multi-sub filter (PageControlBar). Vacío o ausente = todas. */
  subAccountIds?: readonly string[];
  contractRequiredKeys: string[];
  hasContract: boolean;
  today?: Date;
}

export interface SeriesPoint {
  periodStart: string;
  periodLabel: string;
  cobertura: number | null;
  costTotal: number;
}

export interface Series {
  subId?: string;
  subName?: string;
  points: SeriesPoint[];
}

export interface KpisAgg {
  current: number | null;
  vsPrevious: number | null;
  vsRangeStart: number | null;
}

export interface SubKpi {
  subId: string;
  subName: string;
  current: number | null;
  vsPrevious: number | null;
  vsRangeStart: number | null;
}

export interface EvolutionResult {
  series: Series[];
  kpisAgg?: KpisAgg;
  kpisPerSub?: SubKpi[];
  clampedRange?: { requested: Range; effective: Range };
  warnings: string[];
}

function periodStartFor(g: Granularity, isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (g === 'month') {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
  }
  if (g === 'year') {
    return new Date(Date.UTC(d.getUTCFullYear(), 0, 1)).toISOString().slice(0, 10);
  }
  if (g === 'week') {
    const day = d.getUTCDay();
    const diff = (day + 6) % 7;
    const monday = new Date(d);
    monday.setUTCDate(d.getUTCDate() - diff);
    return monday.toISOString().slice(0, 10);
  }
  return isoDate;
}

function groupRowsByPeriod(
  rows: TagSpendRow[],
  granularity: Granularity,
): Map<string, TagSpendRow[]> {
  const map = new Map<string, TagSpendRow[]>();
  for (const r of rows) {
    const bucketISO = periodStartFor(granularity, r.periodStart);
    const list = map.get(bucketISO) ?? [];
    list.push(r);
    map.set(bucketISO, list);
  }
  return map;
}

function computeCoberturaForBucket(
  rowsForBucket: TagSpendRow[],
  keysToAverage: string[],
): { cobertura: number | null; costTotal: number } {
  // Per-key denominator (spec `2026-06-02-tag-quality-plan-2-8-evolution-design.md:43-44`):
  //
  //   cobertura(k)   = costWithValue(k) / SUM(costTotal where tagKey=k OR tagKey='_untagged_')
  //   coberturaBucket = avg(cobertura(k) for k in keysToAverage where denom(k) > 0)
  //
  // _untagged_ se suma al denominador de cada key (no se cuenta como key
  // propia) porque representa costo elegible para esa key pero sin tag.
  //
  // Bug histórico (C7 adversarial review 2026-06-05): usábamos un denominador
  // único bucket-wide = SUM(keysToAverage ∪ _untagged_); cuando 2+ keys
  // contribuían, el denom inflaba y las coberturas reportadas eran ~½ de las
  // reales (45% vs 82% en el worked example del master report).

  const untaggedCost = rowsForBucket
    .filter((r) => r.tagKey === '_untagged_')
    .reduce((s, r) => s + r.costTotal, 0);

  const costTotalForVisible = rowsForBucket
    .filter((r) => keysToAverage.includes(r.tagKey) || r.tagKey === '_untagged_')
    .reduce((s, r) => s + r.costTotal, 0);

  const perKey: number[] = [];
  for (const k of keysToAverage) {
    const keyRows = rowsForBucket.filter((r) => r.tagKey === k);
    const costTotalK = keyRows.reduce((s, r) => s + r.costTotal, 0);
    const costWithK = keyRows.reduce((s, r) => s + r.costWithValue, 0);
    const denom = costTotalK + untaggedCost;
    if (denom === 0) continue;
    perKey.push(costWithK / denom);
  }

  if (perKey.length === 0) {
    return { cobertura: null, costTotal: costTotalForVisible };
  }

  const avg = perKey.reduce((s, v) => s + v, 0) / perKey.length;
  return { cobertura: avg, costTotal: costTotalForVisible };
}

function buildSeriesForGroup(
  rowsByPeriod: Map<string, TagSpendRow[]>,
  periods: Date[],
  granularity: Granularity,
  keysToAverage: string[],
): SeriesPoint[] {
  return periods.map((p) => {
    const isoP = p.toISOString().slice(0, 10);
    const rows = rowsByPeriod.get(isoP) ?? [];
    const { cobertura, costTotal } = computeCoberturaForBucket(rows, keysToAverage);
    return {
      periodStart: isoP,
      periodLabel: periodLabel(p, granularity),
      cobertura,
      costTotal,
    };
  });
}

function computeKpisFromPoints(points: SeriesPoint[]): {
  current: number | null;
  vsPrevious: number | null;
  vsRangeStart: number | null;
} {
  const nonNull = points.filter((p) => p.cobertura !== null);
  if (nonNull.length === 0) return { current: null, vsPrevious: null, vsRangeStart: null };

  const current = nonNull[nonNull.length - 1]!.cobertura;
  const previous = nonNull.length >= 2 ? nonNull[nonNull.length - 2]!.cobertura : null;
  const start = nonNull[0]!.cobertura;

  return {
    current,
    vsPrevious: previous !== null && current !== null ? current - previous : null,
    vsRangeStart: start !== null && current !== null ? current - start : null,
  };
}

export async function getCoverageEvolution(params: EvolutionParams): Promise<EvolutionResult> {
  const today = params.today ?? new Date();
  const buckets = bucketsForRange({ granularity: params.granularity, range: params.range, today });

  const warnings: string[] = [];
  let clampedRange: { requested: Range; effective: Range } | undefined;
  if (buckets.clamped) {
    clampedRange = { requested: params.range, effective: buckets.effectiveRange };
    warnings.push('Granularidad daily limitada a 35 días');
  }

  const keysToAverage = params.selectedKey ? [params.selectedKey] : params.contractRequiredKeys;

  if (keysToAverage.length === 0 && params.hasContract) {
    const emptyPoints: SeriesPoint[] = buckets.periods.map((p) => ({
      periodStart: p.toISOString().slice(0, 10),
      periodLabel: periodLabel(p, params.granularity),
      cobertura: null,
      costTotal: 0,
    }));
    if (params.mode === 'agg') {
      return {
        series: [{ points: emptyPoints }],
        kpisAgg: { current: null, vsPrevious: null, vsRangeStart: null },
        clampedRange,
        warnings,
      };
    }
    return {
      series: [{ subId: '__empty__', points: emptyPoints }],
      kpisPerSub: [],
      clampedRange,
      warnings,
    };
  }

  const fetcher =
    params.granularity === 'month' || params.granularity === 'year'
      ? getMonthlyTagSpend
      : getDailyTagSpend;

  const queryEndISO =
    params.granularity === 'year'
      ? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1))
          .toISOString()
          .slice(0, 10)
      : buckets.end.toISOString().slice(0, 10);

  const queryArgs = {
    contractKeys: keysToAverage,
    startISO: buckets.start.toISOString().slice(0, 10),
    endISO: queryEndISO,
    ...(params.mode === 'agg' && params.subAccountIds && params.subAccountIds.length > 0
      ? { subAccountIds: params.subAccountIds }
      : {}),
  };

  const rawRows = await fetcher(queryArgs);

  if (params.mode === 'agg') {
    const rowsByPeriod = groupRowsByPeriod(rawRows, params.granularity);

    const points = buildSeriesForGroup(
      rowsByPeriod,
      buckets.periods,
      params.granularity,
      keysToAverage,
    );
    return {
      series: [{ points }],
      kpisAgg: computeKpisFromPoints(points),
      clampedRange,
      warnings,
    };
  }

  const subIds = Array.from(new Set(rawRows.map((r) => r.subId)));
  const rowsBySub = new Map<string, TagSpendRow[]>();
  for (const r of rawRows) {
    const list = rowsBySub.get(r.subId) ?? [];
    list.push(r);
    rowsBySub.set(r.subId, list);
  }

  // Resuelve nombres de sub para legend/tooltip/tabla. Fallback al ID si la sub
  // no aparece en dim_sub_account (caso ráro: sub recién creada o eliminada).
  const subRecords = await listSubAccounts();
  const nameMap = new Map(subRecords.map((s) => [s.sub_account_id, s.sub_account_name]));

  const series: Series[] = [];
  const kpisPerSub: SubKpi[] = [];

  for (const subId of subIds) {
    const subRows = rowsBySub.get(subId) ?? [];
    const rowsByPeriod = groupRowsByPeriod(subRows, params.granularity);
    const points = buildSeriesForGroup(
      rowsByPeriod,
      buckets.periods,
      params.granularity,
      keysToAverage,
    );
    const subName = nameMap.get(subId) ?? subId;
    series.push({ subId, subName, points });
    const kpis = computeKpisFromPoints(points);
    kpisPerSub.push({ subId, subName, ...kpis });
  }

  return { series, kpisPerSub, clampedRange, warnings };
}
