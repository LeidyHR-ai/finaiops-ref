import { fabricQuery } from '@/lib/fabric/pool';
import { isFakeMode } from '@/lib/data/source';
import { fakeDailySpend } from '@/lib/data/fake-data';
import type { GlobalFilters } from '@/lib/filters/global';

export type Granularity = 'day' | 'week' | 'month';
export type StackBy =
  | 'service_category'
  | 'service_name'
  | 'sub_account_name'
  | 'region'
  | 'charge_category';

export interface TrendRow {
  period: string;
  [category: string]: string | number;
}

function pivotToStacked(
  rows: Array<{ period: string; category: string; total: number }>,
): TrendRow[] {
  const map = new Map<string, TrendRow>();
  for (const r of rows) {
    if (!map.has(r.period)) map.set(r.period, { period: r.period });
    const entry = map.get(r.period)!;
    entry[r.category] = (Number(entry[r.category] ?? 0) + Number(r.total)) as number;
  }
  return Array.from(map.values()).sort((a, b) => String(a.period).localeCompare(String(b.period)));
}

export async function getTrendSeries(
  f: GlobalFilters,
  granularity: Granularity,
  stackBy: StackBy,
): Promise<{ rows: TrendRow[]; categories: string[] }> {
  if (isFakeMode()) {
    const daily = fakeDailySpend(granularity === 'month' ? 365 : 90);
    const rows = daily.map((r) => ({
      period: new Date(r.charge_period_start).toISOString().slice(0, 10),
      category: (r as unknown as Record<string, unknown>)[stackBy] as string,
      total: r.total_billed,
    }));
    const grouped = pivotToStacked(rows);
    const categories = Array.from(new Set(rows.map((r) => r.category))).slice(0, 8);
    return { rows: grouped, categories };
  }

  const isMonthly = granularity === 'month';
  const table = isMonthly ? 'monthly_spend_fact' : 'daily_spend_fact';
  const dateCol = isMonthly ? 'billing_month' : 'charge_period_start';
  // daily_spend_fact has no service_category column; only monthly does.
  // For non-monthly granularity with stackBy='service_category', fall back to service_name.
  let stackCol: string = stackBy;
  if (!isMonthly && stackBy === 'service_category') stackCol = 'service_name';
  if (!isMonthly && stackBy === 'sub_account_name') stackCol = 'sub_account_id';
  if (!isMonthly && stackBy === 'region') stackCol = 'region_id';
  if (isMonthly && stackBy === 'sub_account_name') stackCol = 'sub_account_id';
  if (isMonthly && stackBy === 'region') stackCol = 'service_category'; // monthly has no region; stack by category

  const subFilter = f.subs.length
    ? `AND sub_account_id IN (${f.subs.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const fromClause = f.from ? `AND ${dateCol} >= '${f.from.toISOString().slice(0, 10)}'` : '';
  const toClause = f.to ? `AND ${dateCol} <= '${f.to.toISOString().slice(0, 10)}'` : '';
  const cur = f.cur.replace(/'/g, "''");

  const rows = await fabricQuery<{ period: string; category: string; total: number }>(`
    SELECT ${dateCol} AS period, ${stackCol} AS category, SUM(billed_cost) AS total
    FROM ${table}
    WHERE billing_currency = '${cur}' ${subFilter} ${fromClause} ${toClause}
    GROUP BY ${dateCol}, ${stackCol}
    ORDER BY ${dateCol}
  `);

  const grouped = pivotToStacked(
    rows.map((r) => ({
      period: new Date(r.period).toISOString().slice(0, 10),
      category: r.category,
      total: Number(r.total),
    })),
  );
  const categories = Array.from(new Set(rows.map((r) => r.category))).slice(0, 8);
  return { rows: grouped, categories };
}
