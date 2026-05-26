import { fabricQuery } from '../pool';
import { subAccountName } from '../sub-account-map';
import { dateLit } from '@/lib/util/sql-dates';
import { escapeSqlString } from '@/lib/util/sql-strings';

export interface AnomalyRow {
  charge_period_start: Date;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  billed_cost: number;
  baseline_30d: number;
  z_score: number;
}

// Anomalía agrupada como evento: días consecutivos del mismo
// (sub × service × region) se colapsan a una sola fila. Reemplaza la vista
// por-día anterior para evitar mostrar 4 filas idénticas de un mismo spike.
export interface AnomalyEvent {
  event_start: Date;
  event_end: Date;
  event_days: number;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  region_id: string;
  total_cost: number;
  avg_baseline: number;
  total_impact: number;
  max_abs_z: number;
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

interface RawAnomalyEvent {
  event_start: Date;
  event_end: Date;
  event_days: number;
  sub_account_id: string;
  service_name: string;
  region_id: string;
  total_cost: number;
  avg_baseline: number;
  total_impact: number;
  max_abs_z: number;
}

export async function listAnomalies(f: AnomalyFilters): Promise<AnomalyRow[]> {
  const top = f.topN ?? 200;
  const minZ = f.minZScore ?? 2;
  const subFilter = f.subAccountIds?.length
    ? `AND a.sub_account_id IN (${f.subAccountIds.map((s) => `'${escapeSqlString(s)}'`).join(',')})`
    : '';
  const fromClause = f.from ? `AND a.charge_period_start >= '${dateLit(f.from)}'` : '';
  const toClause = f.to ? `AND a.charge_period_start <= '${dateLit(f.to)}'` : '';
  const currencyCte = f.currency
    ? `
    daily_currency AS (
      SELECT charge_period_start, sub_account_id, region_id, service_name,
             SUM(billed_cost) AS effective_cost
      FROM daily_spend_fact
      WHERE billing_currency = '${escapeSqlString(f.currency)}'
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

// Devuelve anomalías agrupadas como eventos (días consecutivos del mismo
// combo → una fila) y ordenadas por $impact descendente. El "island and gap"
// se hace via DATEDIFF + ROW_NUMBER: filas consecutivas del mismo combo
// comparten el mismo valor (d_idx - rn), por lo que GROUP BY ese delta
// produce un grupo por evento.
export async function listAnomalyEvents(f: AnomalyFilters): Promise<AnomalyEvent[]> {
  const top = f.topN ?? 200;
  const minZ = f.minZScore ?? 2;
  const subFilter = f.subAccountIds?.length
    ? `AND a.sub_account_id IN (${f.subAccountIds.map((s) => `'${escapeSqlString(s)}'`).join(',')})`
    : '';
  const fromClause = f.from ? `AND a.charge_period_start >= '${dateLit(f.from)}'` : '';
  const toClause = f.to ? `AND a.charge_period_start <= '${dateLit(f.to)}'` : '';
  const currencyCte = f.currency
    ? `daily_currency AS (
      SELECT charge_period_start, sub_account_id, region_id, service_name,
             SUM(billed_cost) AS effective_cost
      FROM daily_spend_fact
      WHERE billing_currency = '${escapeSqlString(f.currency)}'
      GROUP BY charge_period_start, sub_account_id, region_id, service_name
    ),`
    : '';
  const currencyJoin = f.currency
    ? `INNER JOIN daily_currency dc
      ON dc.charge_period_start = a.charge_period_start
     AND dc.sub_account_id = a.sub_account_id
     AND dc.region_id = a.region_id
     AND dc.service_name = a.service_name`
    : '';
  const effectiveCostSelect = f.currency ? 'dc.effective_cost' : 'a.effective_cost';
  const rows = await fabricQuery<RawAnomalyEvent>(`
    WITH ${currencyCte}
    base AS (
      SELECT
        a.charge_period_start,
        a.sub_account_id,
        a.service_name,
        a.region_id,
        ${effectiveCostSelect} AS effective_cost,
        a.rolling_30d_avg,
        a.z_score,
        ABS(${effectiveCostSelect} - a.rolling_30d_avg) AS impact,
        DATEDIFF(day, '2000-01-01', a.charge_period_start) AS d_idx
      FROM daily_anomaly_baseline a
      ${currencyJoin}
      WHERE a.is_anomaly = 1 AND ABS(a.z_score) >= ${minZ}
        ${fromClause} ${toClause} ${subFilter}
    ),
    ranked AS (
      SELECT *,
        ROW_NUMBER() OVER (
          PARTITION BY sub_account_id, service_name, region_id
          ORDER BY charge_period_start
        ) AS rn
      FROM base
    ),
    grouped AS (
      SELECT *, (d_idx - rn) AS grp FROM ranked
    )
    SELECT TOP ${top}
      sub_account_id,
      service_name,
      region_id,
      MIN(charge_period_start) AS event_start,
      MAX(charge_period_start) AS event_end,
      COUNT(*) AS event_days,
      SUM(impact) AS total_impact,
      MAX(ABS(z_score)) AS max_abs_z,
      SUM(effective_cost) AS total_cost,
      AVG(rolling_30d_avg) AS avg_baseline
    FROM grouped
    GROUP BY sub_account_id, service_name, region_id, grp
    ORDER BY SUM(impact) DESC
  `);
  return rows.map((r) => ({
    event_start: r.event_start,
    event_end: r.event_end,
    event_days: Number(r.event_days),
    sub_account_id: r.sub_account_id,
    sub_account_name: subAccountName(r.sub_account_id),
    service_name: r.service_name,
    region_id: r.region_id,
    total_cost: Number(r.total_cost),
    avg_baseline: Number(r.avg_baseline),
    total_impact: Number(r.total_impact),
    max_abs_z: Number(r.max_abs_z),
  }));
}
