import { fabricQuery } from '../pool';

export interface TagSpendRow {
  charge_period_start: Date;
  tag_key: string;
  tag_value: string;
  total_cost: number;
  resource_count: number;
}

export interface TagFilters {
  tagKey?: string;
  from?: Date;
  to?: Date;
  subAccountIds?: string[];
  currency?: string;
}

export interface CoverageByServiceRow {
  service_category: string;
  tagged_cost: number;
  untagged_cost: number;
  coverage_pct: number;
}

export interface DistinctTagValueRow {
  tag_value: string;
  resources: number;
  cost: number;
}

function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function escape(s: string): string {
  return s.replace(/'/g, "''");
}

function firstOfMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

// monthly_spend_by_tag rows are keyed by first-of-month. Floor user
// date-range bounds so a sub-month filter ("Last 7 days") still resolves to
// the month it falls inside instead of matching nothing. Tag tables have
// no daily resolution, so monthly is the finest available granularity for
// tag coverage — the coverage tile effectively reports the month containing
// the user's window.
function dateLitMonth(d: Date): string {
  return dateLit(firstOfMonth(d));
}

function withDefaultMonthlyRange<T extends TagFilters>(f: T): T {
  if (f.from || f.to) return f;
  return { ...f, from: firstOfMonth(), to: new Date() };
}

export async function getMonthlySpendByTag(f: TagFilters): Promise<TagSpendRow[]> {
  const filters = withDefaultMonthlyRange(f);
  const subFilter = filters.subAccountIds?.length
    ? `AND sub_account_id IN (${filters.subAccountIds.map((s) => `'${escape(s)}'`).join(',')})`
    : '';
  // Include the `_untagged_` sentinel bucket alongside the requested tag_key
  // so consumers can compute coverage (tagged vs untagged) from a single result.
  // Structure of the untagged row: { tag_key: '_untagged_', tag_value: '' }.
  const keyFilter = filters.tagKey
    ? `AND tag_key IN ('${escape(filters.tagKey)}', '_untagged_')`
    : '';
  const fromClause = filters.from ? `AND billing_month >= '${dateLitMonth(filters.from)}'` : '';
  const toClause = filters.to ? `AND billing_month <= '${dateLitMonth(filters.to)}'` : '';
  const currencyClause = filters.currency
    ? `AND billing_currency = '${escape(filters.currency)}'`
    : '';
  const rows = await fabricQuery<{
    billing_month: Date;
    tag_key: string;
    tag_value: string;
    total_cost: number;
    resource_count: number;
  }>(`
    SELECT billing_month, tag_key, tag_value,
           SUM(billed_cost) AS total_cost, SUM(resource_count) AS resource_count
    FROM monthly_spend_by_tag
    WHERE 1=1 ${keyFilter} ${subFilter} ${fromClause} ${toClause} ${currencyClause}
    GROUP BY billing_month, tag_key, tag_value
    ORDER BY billing_month, total_cost DESC
  `);
  return rows.map((r) => ({
    charge_period_start: r.billing_month,
    tag_key: r.tag_key,
    tag_value: r.tag_value,
    total_cost: Number(r.total_cost),
    resource_count: Number(r.resource_count),
  }));
}

export async function getCoverageByService(
  tagKey: string,
  f: Omit<TagFilters, 'tagKey'> = {},
): Promise<CoverageByServiceRow[]> {
  // monthly_spend_by_tag does NOT have service_category in the actual schema.
  // We aggregate by tag presence and join service_category from monthly_spend_fact.
  const filters = withDefaultMonthlyRange(f);
  const subFilter = filters.subAccountIds?.length
    ? `AND sub_account_id IN (${filters.subAccountIds.map((s) => `'${escape(s)}'`).join(',')})`
    : '';
  const subFilterT = filters.subAccountIds?.length
    ? `AND t.sub_account_id IN (${filters.subAccountIds.map((s) => `'${escape(s)}'`).join(',')})`
    : '';
  const fromClause = filters.from ? `AND billing_month >= '${dateLitMonth(filters.from)}'` : '';
  const toClause = filters.to ? `AND billing_month <= '${dateLitMonth(filters.to)}'` : '';
  const fromClauseT = filters.from ? `AND t.billing_month >= '${dateLitMonth(filters.from)}'` : '';
  const toClauseT = filters.to ? `AND t.billing_month <= '${dateLitMonth(filters.to)}'` : '';
  // billing_currency is now present on both monthly_spend_fact and monthly_spend_by_tag.
  const currencyClause = filters.currency
    ? `AND billing_currency = '${escape(filters.currency)}'`
    : '';
  const currencyClauseT = filters.currency
    ? `AND t.billing_currency = '${escape(filters.currency)}'`
    : '';
  return fabricQuery<CoverageByServiceRow>(`
    WITH spend_by_cat AS (
      SELECT service_category, SUM(billed_cost) AS total_cost
      FROM monthly_spend_fact
      WHERE 1=1 ${fromClause} ${toClause} ${subFilter} ${currencyClause}
      GROUP BY service_category
    ),
    tagged_per_sub AS (
      SELECT t.sub_account_id,
             SUM(CASE WHEN t.tag_key = '_untagged_' THEN 0 ELSE t.billed_cost END) AS tagged_cost,
             SUM(CASE WHEN t.tag_key = '_untagged_' THEN t.billed_cost ELSE 0 END) AS untagged_cost
      FROM monthly_spend_by_tag t
      WHERE t.tag_key IN ('${escape(tagKey)}', '_untagged_')
        ${fromClauseT}
        ${toClauseT}
        ${subFilterT}
        ${currencyClauseT}
      GROUP BY t.sub_account_id
    ),
    totals AS (
      SELECT
        SUM(tagged_cost) AS tagged_cost,
        SUM(untagged_cost) AS untagged_cost
      FROM tagged_per_sub
    )
    SELECT
      cat.service_category,
      ROUND(cat.total_cost * (totals.tagged_cost / NULLIF(totals.tagged_cost + totals.untagged_cost, 0)), 2) AS tagged_cost,
      ROUND(cat.total_cost * (totals.untagged_cost / NULLIF(totals.tagged_cost + totals.untagged_cost, 0)), 2) AS untagged_cost,
      ROUND(100.0 * (totals.tagged_cost / NULLIF(totals.tagged_cost + totals.untagged_cost, 0)), 2) AS coverage_pct
    FROM spend_by_cat cat CROSS JOIN totals
    ORDER BY coverage_pct
  `);
}

export async function getDistinctTagValues(
  tagKey: string,
  period: Date,
): Promise<DistinctTagValueRow[]> {
  return fabricQuery<DistinctTagValueRow>(`
    SELECT tag_value,
           SUM(resource_count) AS resources,
           SUM(billed_cost) AS cost
    FROM monthly_spend_by_tag
    WHERE tag_key = '${escape(tagKey)}'
      AND billing_month = '${dateLit(period)}'
    GROUP BY tag_value
    ORDER BY cost DESC
  `);
}
