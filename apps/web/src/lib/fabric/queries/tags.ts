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

export async function getMonthlySpendByTag(f: TagFilters): Promise<TagSpendRow[]> {
  const subFilter = f.subAccountIds?.length
    ? `AND sub_account_id IN (${f.subAccountIds.map((s) => `'${escape(s)}'`).join(',')})`
    : '';
  const keyFilter = f.tagKey ? `AND tag_key = '${escape(f.tagKey)}'` : '';
  const fromClause = f.from ? `AND charge_period_start >= '${dateLit(f.from)}'` : '';
  const toClause = f.to ? `AND charge_period_start <= '${dateLit(f.to)}'` : '';
  return fabricQuery<TagSpendRow>(`
    SELECT charge_period_start, tag_key, tag_value,
           SUM(billed_cost) AS total_cost, SUM(resource_count) AS resource_count
    FROM monthly_spend_by_tag
    WHERE 1=1 ${keyFilter} ${subFilter} ${fromClause} ${toClause}
    GROUP BY charge_period_start, tag_key, tag_value
    ORDER BY charge_period_start, total_cost DESC
  `);
}

export async function getCoverageByService(
  tagKey: string,
  period: Date,
  subAccountIds?: string[],
): Promise<CoverageByServiceRow[]> {
  const subFilter = subAccountIds?.length
    ? `AND sub_account_id IN (${subAccountIds.map((s) => `'${escape(s)}'`).join(',')})`
    : '';
  return fabricQuery<CoverageByServiceRow>(`
    SELECT
      service_category,
      SUM(CASE WHEN tag_value = '_untagged_' THEN 0 ELSE billed_cost END) AS tagged_cost,
      SUM(CASE WHEN tag_value = '_untagged_' THEN billed_cost ELSE 0 END) AS untagged_cost,
      CASE WHEN SUM(billed_cost) = 0 THEN 0
           ELSE 100.0 * SUM(CASE WHEN tag_value = '_untagged_' THEN 0 ELSE billed_cost END) / SUM(billed_cost)
      END AS coverage_pct
    FROM monthly_spend_by_tag
    WHERE tag_key = '${escape(tagKey)}'
      AND charge_period_start = '${dateLit(period)}'
      ${subFilter}
    GROUP BY service_category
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
      AND charge_period_start = '${dateLit(period)}'
      AND tag_value <> '_untagged_'
    GROUP BY tag_value
    ORDER BY cost DESC
  `);
}
