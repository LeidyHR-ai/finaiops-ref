import { fabricQuery } from '../pool';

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

export async function listAnomalies(f: AnomalyFilters): Promise<AnomalyRow[]> {
  const top = f.topN ?? 200;
  const minZ = f.minZScore ?? 2;
  const subFilter = f.subAccountIds?.length
    ? `AND sub_account_id IN (${f.subAccountIds.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const fromClause = f.from
    ? `AND charge_period_start >= '${f.from.toISOString().slice(0, 10)}'`
    : '';
  const toClause = f.to ? `AND charge_period_start <= '${f.to.toISOString().slice(0, 10)}'` : '';
  return fabricQuery<AnomalyRow>(`
    SELECT TOP ${top}
      charge_period_start, sub_account_id, sub_account_name, service_name,
      billed_cost, baseline_30d, z_score
    FROM daily_anomaly_baseline
    WHERE is_anomaly = 1 AND ABS(z_score) >= ${minZ}
      ${fromClause} ${toClause} ${subFilter}
    ORDER BY ABS(z_score) DESC
  `);
}
