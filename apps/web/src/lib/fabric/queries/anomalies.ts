import { fabricQuery } from '../pool';
import { subAccountName } from '../sub-account-map';

export interface AnomalyRow {
  charge_period_start: Date;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  billed_cost: number;
  baseline_30d: number;
  z_score: number;
}

export interface AnomalyFilters {
  from?: Date;
  to?: Date;
  subAccountIds?: string[];
  currency?: string;
  minZScore?: number;
  topN?: number;
}

export type Severity = 'low' | 'medium' | 'high';

export function severityFromZ(z: number): Severity {
  const a = Math.abs(z);
  if (a >= 4) return 'high';
  if (a >= 3) return 'medium';
  return 'low';
}

interface RawAnomaly {
  charge_period_start: Date;
  sub_account_id: string;
  service_name: string;
  effective_cost: number;
  rolling_30d_avg: number;
  z_score: number;
}

function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function escape(s: string): string {
  return s.replace(/'/g, "''");
}

export async function listAnomalies(f: AnomalyFilters): Promise<AnomalyRow[]> {
  const top = f.topN ?? 200;
  const minZ = f.minZScore ?? 2;
  const subFilter = f.subAccountIds?.length
    ? `AND a.sub_account_id IN (${f.subAccountIds.map((s) => `'${escape(s)}'`).join(',')})`
    : '';
  const fromClause = f.from ? `AND a.charge_period_start >= '${dateLit(f.from)}'` : '';
  const toClause = f.to ? `AND a.charge_period_start <= '${dateLit(f.to)}'` : '';
  const currencyCte = f.currency
    ? `
    daily_currency AS (
      SELECT charge_period_start, sub_account_id, region_id, service_name,
             SUM(billed_cost) AS effective_cost
      FROM daily_spend_fact
      WHERE billing_currency = '${escape(f.currency)}'
      GROUP BY charge_period_start, sub_account_id, region_id, service_name
    ),
  `
    : '';
  const currencyJoin = f.currency
    ? `
    INNER JOIN daily_currency dc
      ON dc.charge_period_start = a.charge_period_start
     AND dc.sub_account_id = a.sub_account_id
     AND dc.region_id = a.region_id
     AND dc.service_name = a.service_name
  `
    : '';
  const effectiveCostSelect = f.currency ? 'dc.effective_cost' : 'a.effective_cost';
  const rows = await fabricQuery<RawAnomaly>(`
    WITH ${currencyCte}
    filtered AS (
      SELECT TOP ${top}
        a.charge_period_start, a.sub_account_id, a.service_name,
        ${effectiveCostSelect} AS effective_cost,
        a.rolling_30d_avg, a.z_score
      FROM daily_anomaly_baseline a
      ${currencyJoin}
      WHERE a.is_anomaly = 1 AND ABS(a.z_score) >= ${minZ}
        ${fromClause} ${toClause} ${subFilter}
      ORDER BY ABS(a.z_score) DESC
    )
    SELECT TOP ${top}
      charge_period_start, sub_account_id, service_name,
      effective_cost, rolling_30d_avg, z_score
    FROM filtered
    ORDER BY ABS(z_score) DESC
  `);
  return rows.map((r) => ({
    charge_period_start: r.charge_period_start,
    sub_account_id: r.sub_account_id,
    sub_account_name: subAccountName(r.sub_account_id),
    service_name: r.service_name,
    billed_cost: Number(r.effective_cost),
    baseline_30d: Number(r.rolling_30d_avg),
    z_score: Number(r.z_score),
  }));
}
