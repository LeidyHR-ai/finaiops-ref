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

function buildMonthlyWhere(f: SpendFilters): string {
  const clauses: string[] = ['1=1'];
  if (f.from) clauses.push(`billing_month >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`billing_month <= '${dateLit(f.to)}'`);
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
  region_id: string;
  charge_category: string;
  billing_currency: string;
  total_billed: number;
}

export async function getDailySpend(f: SpendFilters): Promise<DailySpendRow[]> {
  const where = buildDailyWhere(f);
  const rows = await fabricQuery<RawDailySpend>(`
    SELECT charge_period_start, sub_account_id, service_name,
           region_id, charge_category, billing_currency,
           SUM(billed_cost) AS total_billed
    FROM daily_spend_fact
    WHERE ${where}
    GROUP BY charge_period_start, sub_account_id, service_name,
             region_id, charge_category, billing_currency
    ORDER BY charge_period_start
  `);
  return rows.map((r) => ({
    charge_period_start: r.charge_period_start,
    sub_account_id: r.sub_account_id,
    sub_account_name: subAccountName(r.sub_account_id),
    service_name: r.service_name,
    service_category: null,
    region: r.region_id,
    charge_category: r.charge_category,
    billing_currency: r.billing_currency,
    total_billed: Number(r.total_billed),
  }));
}

export async function getMonthlySpendByService(
  f: SpendFilters & { topN?: number },
): Promise<Array<{ service_name: string; total: number }>> {
  const limit = f.topN ?? 10;
  const where = buildMonthlyWhere(f);
  return fabricQuery(`
    SELECT TOP ${limit} service_name, SUM(billed_cost) AS total
    FROM monthly_spend_fact
    WHERE ${where}
    GROUP BY service_name
    ORDER BY total DESC
  `);
}

export async function getMoMComparison(
  f: SpendFilters,
): Promise<{ current: number; previous: number; deltaPct: number }> {
  const where = buildMonthlyWhere(f);
  const r = await fabricQuery<{ period: string; total: number }>(`
    WITH cur AS (
      SELECT 'current' AS period, SUM(billed_cost) AS total FROM monthly_spend_fact
      WHERE billing_month = DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1) AND ${where}
    ),
    prev AS (
      SELECT 'previous' AS period, SUM(billed_cost) AS total FROM monthly_spend_fact
      WHERE billing_month = DATEADD(month, -1, DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)) AND ${where}
    )
    SELECT * FROM cur UNION ALL SELECT * FROM prev
  `);
  const current = Number(r.find((x) => x.period === 'current')?.total ?? 0);
  const previous = Number(r.find((x) => x.period === 'previous')?.total ?? 0);
  const deltaPct = previous === 0 ? 0 : ((current - previous) / previous) * 100;
  return { current, previous, deltaPct };
}
