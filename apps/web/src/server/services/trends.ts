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

interface RawTrendRow {
  period: string | Date;
  category: string | null;
  total: number;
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

function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function quoteList(values: string[]): string {
  return values.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
}

function utcDateOnly(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function dailyGoldCutoff(today = new Date()): Date {
  const cutoff = utcDateOnly(today);
  cutoff.setUTCDate(cutoff.getUTCDate() - 35);
  return cutoff;
}

function dailyStackColumns(stackBy: StackBy): { gold: string; silver: string } {
  switch (stackBy) {
    case 'service_category':
      return { gold: 'service_category', silver: 'ServiceCategory' };
    case 'service_name':
      return { gold: 'service_name', silver: 'ServiceName' };
    case 'sub_account_name':
      return { gold: 'sub_account_id', silver: 'SubAccountId' };
    case 'region':
      return { gold: 'region_id', silver: 'RegionId' };
    case 'charge_category':
      return { gold: 'charge_category', silver: 'ChargeCategory' };
  }
}

function monthlyStackColumn(stackBy: StackBy): string {
  if (stackBy === 'sub_account_name') return 'sub_account_id';
  if (stackBy === 'region') return 'service_category';
  return stackBy;
}

function shouldQuerySilverDaily(f: GlobalFilters, cutoff: Date): boolean {
  const fromBeforeCutoff = f.from !== null && f.from.getTime() < cutoff.getTime();
  const toBeforeCutoff = f.to !== null && f.to.getTime() < cutoff.getTime();
  return fromBeforeCutoff || (f.from === null && toBeforeCutoff);
}

function shouldQueryGoldDaily(f: GlobalFilters, cutoff: Date): boolean {
  return f.to === null || f.to.getTime() >= cutoff.getTime();
}

function buildGoldDailyWhere(f: GlobalFilters, cutoff: Date): string {
  const clauses = [`billing_currency = '${f.cur.replace(/'/g, "''")}'`];
  if (f.from && f.from.getTime() > cutoff.getTime()) {
    clauses.push(`charge_period_start >= '${dateLit(f.from)}'`);
  } else {
    clauses.push(`charge_period_start >= '${dateLit(cutoff)}'`);
  }
  if (f.to) clauses.push(`charge_period_start <= '${dateLit(f.to)}'`);
  if (f.subs.length) clauses.push(`sub_account_id IN (${quoteList(f.subs)})`);
  return clauses.join(' AND ');
}

function buildSilverDailyWhere(f: GlobalFilters, cutoff: Date): string {
  const clauses = [
    `BillingCurrency = '${f.cur.replace(/'/g, "''")}'`,
    `ChargePeriodStart < '${dateLit(cutoff)}'`,
  ];
  if (f.from) clauses.push(`ChargePeriodStart >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`ChargePeriodStart <= '${dateLit(f.to)}'`);
  if (f.subs.length) clauses.push(`SubAccountId IN (${quoteList(f.subs)})`);
  return clauses.join(' AND ');
}

function buildDailyTrendQuery(f: GlobalFilters, stackBy: StackBy): string {
  const cutoff = dailyGoldCutoff();
  const stack = dailyStackColumns(stackBy);
  const selects: string[] = [];

  if (shouldQuerySilverDaily(f, cutoff)) {
    selects.push(`
      SELECT ChargePeriodStart AS period, ${stack.silver} AS category, SUM(BilledCost) AS total
      FROM silver_focus_cost
      WHERE ${buildSilverDailyWhere(f, cutoff)}
      GROUP BY ChargePeriodStart, ${stack.silver}
    `);
  }

  if (shouldQueryGoldDaily(f, cutoff)) {
    selects.push(`
      SELECT charge_period_start AS period, ${stack.gold} AS category, SUM(billed_cost) AS total
      FROM daily_spend_fact
      WHERE ${buildGoldDailyWhere(f, cutoff)}
      GROUP BY charge_period_start, ${stack.gold}
    `);
  }

  if (selects.length === 0) {
    return `
      SELECT charge_period_start AS period, ${stack.gold} AS category, SUM(billed_cost) AS total
      FROM daily_spend_fact
      WHERE 1=0
      GROUP BY charge_period_start, ${stack.gold}
    `;
  }

  return `
    ${selects.join('\n    UNION ALL\n')}
    ORDER BY period
  `;
}

function buildMonthlyTrendQuery(f: GlobalFilters, stackBy: StackBy): string {
  const stackCol = monthlyStackColumn(stackBy);
  const subFilter = f.subs.length
    ? `AND sub_account_id IN (${f.subs.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const fromClause = f.from ? `AND billing_month >= '${dateLit(f.from)}'` : '';
  const toClause = f.to ? `AND billing_month <= '${dateLit(f.to)}'` : '';
  const cur = f.cur.replace(/'/g, "''");

  return `
    SELECT billing_month AS period, ${stackCol} AS category, SUM(billed_cost) AS total
    FROM monthly_spend_fact
    WHERE billing_currency = '${cur}' ${subFilter} ${fromClause} ${toClause}
    GROUP BY billing_month, ${stackCol}
    ORDER BY billing_month
  `;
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

  const query =
    granularity === 'month' ? buildMonthlyTrendQuery(f, stackBy) : buildDailyTrendQuery(f, stackBy);
  const rows = await fabricQuery<RawTrendRow>(query);

  const normalizedRows = rows.map((r) => ({
    period: new Date(r.period).toISOString().slice(0, 10),
    category: r.category ?? 'Uncategorized',
    total: Number(r.total),
  }));

  const grouped = pivotToStacked(normalizedRows);
  const categories = Array.from(new Set(normalizedRows.map((r) => r.category))).slice(0, 8);
  return { rows: grouped, categories };
}
