import { fabricQuery } from '../pool';
import { subAccountName } from '../sub-account-map';

export interface DailySpendRow {
  charge_period_start: Date;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  service_category: string | null;
  region: string;
  charge_category: string;
  billing_currency: string;
  total_billed: number;
}

export interface SpendFilters {
  subAccountIds?: string[];
  from?: Date;
  to?: Date;
  currency?: string;
  serviceNames?: string[];
}

function quoteList(values: string[]): string {
  return values.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
}

function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function utcDateOnly(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function dailyGoldCutoff(today = new Date()): Date {
  const cutoff = utcDateOnly(today);
  cutoff.setUTCDate(cutoff.getUTCDate() - 35);
  return cutoff;
}

function firstOfMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function addMonths(d: Date, months: number): Date {
  const monthStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(
    Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      monthStart.getUTCFullYear(),
      monthStart.getUTCMonth(),
      Math.min(d.getUTCDate(), lastDay),
    ),
  );
}

function withDefaultMonthlyRange(f: SpendFilters): SpendFilters {
  if (f.from || f.to) return f;
  return { ...f, from: firstOfMonth(), to: new Date() };
}

function shiftMonthlyRange(f: SpendFilters, months: number): SpendFilters {
  return {
    ...f,
    from: f.from ? addMonths(f.from, months) : undefined,
    to: f.to ? addMonths(f.to, months) : undefined,
  };
}

function buildDailyWhere(f: SpendFilters): string {
  const clauses: string[] = ['1=1'];
  if (f.from) clauses.push(`charge_period_start >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`charge_period_start <= '${dateLit(f.to)}'`);
  if (f.currency) clauses.push(`billing_currency = '${f.currency.replace(/'/g, "''")}'`);
  if (f.subAccountIds?.length) {
    clauses.push(`sub_account_id IN (${quoteList(f.subAccountIds)})`);
  }
  if (f.serviceNames?.length) {
    clauses.push(`service_name IN (${quoteList(f.serviceNames)})`);
  }
  return clauses.join(' AND ');
}

function buildSilverDailyWhere(f: SpendFilters, before?: Date): string {
  const clauses: string[] = ['1=1'];
  if (f.from) clauses.push(`ChargePeriodStart >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`ChargePeriodStart <= '${dateLit(f.to)}'`);
  if (before) clauses.push(`ChargePeriodStart < '${dateLit(before)}'`);
  if (f.currency) clauses.push(`BillingCurrency = '${f.currency.replace(/'/g, "''")}'`);
  if (f.subAccountIds?.length) {
    clauses.push(`SubAccountId IN (${quoteList(f.subAccountIds)})`);
  }
  if (f.serviceNames?.length) {
    clauses.push(`ServiceName IN (${quoteList(f.serviceNames)})`);
  }
  return clauses.join(' AND ');
}

function buildMonthlyWhere(f: SpendFilters): string {
  // monthly_spend_fact rows are keyed by first-of-month (e.g., '2026-05-01').
  // Comparing against an arbitrary day from a date-range filter would exclude
  // every month whose first day is not inside the [from, to] interval — the
  // classic "Last 7 days" → $0 case. Floor both bounds to first-of-month so
  // a 7-day window inside May matches May, and the previous-month shift
  // matches the previous month.
  const clauses: string[] = ['1=1'];
  if (f.from) clauses.push(`billing_month >= '${dateLit(firstOfMonth(f.from))}'`);
  if (f.to) clauses.push(`billing_month <= '${dateLit(firstOfMonth(f.to))}'`);
  if (f.currency) clauses.push(`billing_currency = '${f.currency.replace(/'/g, "''")}'`);
  if (f.subAccountIds?.length) {
    clauses.push(`sub_account_id IN (${quoteList(f.subAccountIds)})`);
  }
  if (f.serviceNames?.length) {
    clauses.push(`service_name IN (${quoteList(f.serviceNames)})`);
  }
  return clauses.join(' AND ');
}

interface RawDailySpend {
  charge_period_start: Date;
  sub_account_id: string;
  service_name: string;
  service_category: string | null;
  region_id: string;
  charge_category: string;
  billing_currency: string;
  total_billed: number;
}

function shouldQuerySilverDaily(f: SpendFilters, cutoff: Date): boolean {
  const fromBeforeCutoff = f.from !== undefined && f.from.getTime() < cutoff.getTime();
  const toBeforeCutoff = f.to !== undefined && f.to.getTime() < cutoff.getTime();
  return fromBeforeCutoff || (f.from === undefined && toBeforeCutoff);
}

function shouldQueryGoldDaily(f: SpendFilters, cutoff: Date): boolean {
  return f.to === undefined || f.to.getTime() >= cutoff.getTime();
}

function maxDate(a: Date | undefined, b: Date): Date {
  if (!a) return b;
  return a.getTime() > b.getTime() ? a : b;
}

export async function getDailySpend(f: SpendFilters): Promise<DailySpendRow[]> {
  const cutoff = dailyGoldCutoff();
  const selects: string[] = [];

  if (shouldQuerySilverDaily(f, cutoff)) {
    const where = buildSilverDailyWhere(f, cutoff);
    selects.push(`
      SELECT ChargePeriodStart AS charge_period_start,
             SubAccountId AS sub_account_id,
             ServiceName AS service_name,
             ServiceCategory AS service_category,
             RegionId AS region_id,
             ChargeCategory AS charge_category,
             BillingCurrency AS billing_currency,
             SUM(BilledCost) AS total_billed
      FROM silver_focus_cost
      WHERE ${where}
      GROUP BY ChargePeriodStart, SubAccountId, ServiceName,
               ServiceCategory, RegionId, ChargeCategory, BillingCurrency
    `);
  }

  if (shouldQueryGoldDaily(f, cutoff)) {
    const where = buildDailyWhere({ ...f, from: maxDate(f.from, cutoff) });
    selects.push(`
      SELECT charge_period_start, sub_account_id, service_name,
             service_category, region_id, charge_category, billing_currency,
             SUM(billed_cost) AS total_billed
      FROM daily_spend_fact
      WHERE ${where}
      GROUP BY charge_period_start, sub_account_id, service_name,
               service_category, region_id, charge_category, billing_currency
    `);
  }

  if (selects.length === 0) return [];

  const rows = await fabricQuery<RawDailySpend>(`
    ${selects.join('\n    UNION ALL\n')}
    ORDER BY charge_period_start
  `);

  return rows.map((r) => ({
    charge_period_start: r.charge_period_start,
    sub_account_id: r.sub_account_id,
    sub_account_name: subAccountName(r.sub_account_id),
    service_name: r.service_name,
    service_category: r.service_category ?? null,
    region: r.region_id,
    charge_category: r.charge_category,
    billing_currency: r.billing_currency,
    total_billed: Number(r.total_billed),
  }));
}

// Returns `true` when no explicit date range is selected — i.e., the dashboard
// is in its default "current month MTD" state. In that case, pre-aggregated
// monthly tables give the fastest and most correct answer.
function isDefaultMonthlyView(f: SpendFilters): boolean {
  return !f.from && !f.to;
}

// Shift a [from, to] window back by its own length so that the user's filter
// gets an apples-to-apples comparison ("Last 7 days" → previous 7 days).
function shiftRangeBackByLength(f: SpendFilters): SpendFilters {
  if (!f.from || !f.to) return f;
  const lengthMs = f.to.getTime() - f.from.getTime();
  const prevTo = new Date(f.from.getTime() - 86_400_000); // day before f.from
  const prevFrom = new Date(prevTo.getTime() - lengthMs);
  return { ...f, from: prevFrom, to: prevTo };
}

export async function getMonthlySpendByService(
  f: SpendFilters & { topN?: number },
): Promise<Array<{ service_name: string; total: number }>> {
  const limit = f.topN ?? 10;
  if (isDefaultMonthlyView(f)) {
    const where = buildMonthlyWhere(withDefaultMonthlyRange(f));
    return fabricQuery(`
      SELECT TOP ${limit} service_name, SUM(billed_cost) AS total
      FROM monthly_spend_fact
      WHERE ${where}
      GROUP BY service_name
      ORDER BY total DESC
    `);
  }
  // User picked a date range: sum from daily_spend_fact so the result is
  // exactly the period the user selected, not the month it falls inside.
  const where = buildDailyWhere(f);
  return fabricQuery(`
    SELECT TOP ${limit} service_name, SUM(billed_cost) AS total
    FROM daily_spend_fact
    WHERE ${where}
    GROUP BY service_name
    ORDER BY total DESC
  `);
}

export async function getMoMComparison(
  f: SpendFilters,
): Promise<{ current: number; previous: number; deltaPct: number }> {
  // Default view (no filter): use pre-aggregated monthly tables for speed.
  // current = this month, previous = last month — true month-over-month.
  if (isDefaultMonthlyView(f)) {
    const currentWhere = buildMonthlyWhere(withDefaultMonthlyRange(f));
    const previousWhere = buildMonthlyWhere(shiftMonthlyRange(withDefaultMonthlyRange(f), -1));
    const r = await fabricQuery<{ period: string; total: number }>(`
      WITH cur AS (
        SELECT 'current' AS period, SUM(billed_cost) AS total FROM monthly_spend_fact
        WHERE ${currentWhere}
      ),
      prev AS (
        SELECT 'previous' AS period, SUM(billed_cost) AS total FROM monthly_spend_fact
        WHERE ${previousWhere}
      )
      SELECT * FROM cur UNION ALL SELECT * FROM prev
    `);
    const current = Number(r.find((x) => x.period === 'current')?.total ?? 0);
    const previous = Number(r.find((x) => x.period === 'previous')?.total ?? 0);
    const deltaPct = previous === 0 ? 0 : ((current - previous) / previous) * 100;
    return { current, previous, deltaPct };
  }

  // User picked a date range: sum exactly that window from daily_spend_fact
  // and compare against the same-length window immediately before it.
  const currentWhere = buildDailyWhere(f);
  const previousWhere = buildDailyWhere(shiftRangeBackByLength(f));
  const r = await fabricQuery<{ period: string; total: number }>(`
    WITH cur AS (
      SELECT 'current' AS period, SUM(billed_cost) AS total FROM daily_spend_fact
      WHERE ${currentWhere}
    ),
    prev AS (
      SELECT 'previous' AS period, SUM(billed_cost) AS total FROM daily_spend_fact
      WHERE ${previousWhere}
    )
    SELECT * FROM cur UNION ALL SELECT * FROM prev
  `);
  const current = Number(r.find((x) => x.period === 'current')?.total ?? 0);
  const previous = Number(r.find((x) => x.period === 'previous')?.total ?? 0);
  const deltaPct = previous === 0 ? 0 : ((current - previous) / previous) * 100;
  return { current, previous, deltaPct };
}
