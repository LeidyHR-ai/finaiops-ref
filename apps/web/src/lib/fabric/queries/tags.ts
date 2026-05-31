import { fabricQuery } from '../pool';
import { dateLit, endOfYesterdayInTenantTz, firstOfMonth } from '@/lib/util/sql-dates';
import { escapeSqlString } from '@/lib/util/sql-strings';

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

// Mismo guard que apps/web/src/server/services/explorer.ts:safeJsonPath —
// los tag keys reales de TI724 son alfanuméricos + underscore/guion.
const TAG_KEY_SAFE_RE = /^[A-Za-z0-9_-]+$/;
function safeJsonPath(key: string): string {
  if (!TAG_KEY_SAFE_RE.test(key)) {
    throw new Error(
      `Tag key "${key}" contiene caracteres no soportados (solo letras, números, guiones bajos y guiones medios).`,
    );
  }
  return `'$.${key}'`;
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
  // Upper bound default = ayer en hora del tenant (D-1 local). Hoy local
  // aún se está ingiriendo en Azure CM → caída visual engañosa a cero.
  return { ...f, from: firstOfMonth(), to: endOfYesterdayInTenantTz() };
}

export async function getMonthlySpendByTag(f: TagFilters): Promise<TagSpendRow[]> {
  const filters = withDefaultMonthlyRange(f);
  const subFilter = filters.subAccountIds?.length
    ? `AND sub_account_id IN (${filters.subAccountIds.map((s) => `'${escapeSqlString(s)}'`).join(',')})`
    : '';
  // Include the `_untagged_` sentinel bucket alongside the requested tag_key
  // so consumers can compute coverage (tagged vs untagged) from a single result.
  // Structure of the untagged row: { tag_key: '_untagged_', tag_value: '' }.
  const keyFilter = filters.tagKey
    ? `AND tag_key IN ('${escapeSqlString(filters.tagKey)}', '_untagged_')`
    : '';
  const fromClause = filters.from ? `AND billing_month >= '${dateLitMonth(filters.from)}'` : '';
  const toClause = filters.to ? `AND billing_month <= '${dateLitMonth(filters.to)}'` : '';
  const currencyClause = filters.currency
    ? `AND billing_currency = '${escapeSqlString(filters.currency)}'`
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
  // Cobertura REAL por service_category. Versión anterior usaba
  // monthly_spend_by_tag (que no tiene service_category) y aplicaba un ratio
  // global a cada categoría — todas heredaban el mismo coverage_pct, lo que
  // hacía imposible identificar qué servicios estaban peor taggeados.
  //
  // Solución: silver_focus_cost tiene ServiceCategory + Tags_json (desde la
  // sesión paralela ~/FOCUS/ commit 9608a96). Calculamos tagged/untagged per
  // categoría con JSON_VALUE(Tags_json, '$.<tagKey>'). Más caro que la tag
  // table (silver es row-level) pero matemáticamente correcto.
  const filters = withDefaultMonthlyRange(f);
  const jsonPath = safeJsonPath(tagKey);
  const subFilter = filters.subAccountIds?.length
    ? `AND SubAccountId IN (${filters.subAccountIds.map((s) => `'${escapeSqlString(s)}'`).join(',')})`
    : '';
  const fromClause = filters.from ? `AND ChargePeriodStart >= '${dateLit(filters.from)}'` : '';
  const toClause = filters.to ? `AND ChargePeriodStart <= '${dateLit(filters.to)}'` : '';
  const currencyClause = filters.currency
    ? `AND BillingCurrency = '${escapeSqlString(filters.currency)}'`
    : '';
  return fabricQuery<CoverageByServiceRow>(`
    WITH spend_by_cat AS (
      SELECT
        ServiceCategory AS service_category,
        SUM(CASE WHEN JSON_VALUE(Tags_json, ${jsonPath}) IS NOT NULL THEN BilledCost ELSE 0 END) AS tagged_cost,
        SUM(CASE WHEN JSON_VALUE(Tags_json, ${jsonPath}) IS NULL THEN BilledCost ELSE 0 END) AS untagged_cost
      FROM silver_focus_cost
      WHERE 1=1 ${fromClause} ${toClause} ${subFilter} ${currencyClause}
      GROUP BY ServiceCategory
    )
    SELECT
      service_category,
      ROUND(tagged_cost, 2) AS tagged_cost,
      ROUND(untagged_cost, 2) AS untagged_cost,
      ROUND(100.0 * tagged_cost / NULLIF(tagged_cost + untagged_cost, 0), 2) AS coverage_pct
    FROM spend_by_cat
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
    WHERE tag_key = '${escapeSqlString(tagKey)}'
      AND billing_month = '${dateLit(period)}'
    GROUP BY tag_value
    ORDER BY cost DESC
  `);
}

export interface DetectedTagKeyRow {
  tag_key: string;
  total_cost: number;
  values_count: number;
}

/**
 * Lista las tag_keys distintas en `monthly_spend_by_tag` (excluye el bucket
 * sentinel `_untagged_`), ordenadas por costo total descendente.
 *
 * Sirve al wizard de firma del contrato para mostrar al cliente qué tags
 * ya existen en sus datos y permitirle agregarlas al contrato con un click.
 *
 * Ventana: por defecto últimos 90 días, configurable. Cap top 20 keys.
 */
export async function getDetectedTagKeys(
  options: { limit?: number; lookbackDays?: number } = {},
): Promise<DetectedTagKeyRow[]> {
  const limit = options.limit ?? 20;
  const lookbackDays = options.lookbackDays ?? 90;
  const rows = await fabricQuery<{
    tag_key: string;
    total_cost: number;
    values_count: number;
  }>(`
    SELECT TOP ${limit}
           tag_key,
           SUM(billed_cost) AS total_cost,
           COUNT(DISTINCT tag_value) AS values_count
    FROM monthly_spend_by_tag
    WHERE tag_key <> '_untagged_'
      AND billing_month >= DATEADD(day, -${lookbackDays}, CAST(GETUTCDATE() AS DATE))
    GROUP BY tag_key
    ORDER BY total_cost DESC
  `);
  return rows.map((r) => ({
    tag_key: r.tag_key,
    total_cost: Number(r.total_cost),
    values_count: Number(r.values_count),
  }));
}
