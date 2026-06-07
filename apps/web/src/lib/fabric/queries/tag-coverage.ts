import { jsonValueExpr, isKeyPresentNonEmptyExpr } from './tag-json';
import { fabricQuery } from '../pool';
import { escapeSqlString } from '@/lib/util/sql-strings';
import { assertTagKeySafe, sanitize } from '@/lib/tag-quality/tag-key-safe';

// Re-export `sanitize` desde el helper compartido para que los importadores
// existentes (`tag-quality-metrics`) sigan resolviendo sin cambios.
export { sanitize };

export interface ContractKeySpec {
  name: string;
  isRequired: boolean;
}

export interface CanonicalValueSpec {
  keyName: string;
  valueName: string;
}

export interface SubOverrideSpec {
  subAccountId: string;
  keyName: string;
  aflojaRequerida: boolean;
}

export interface BuildArgs {
  contractKeys: ContractKeySpec[];
  canonicalValues: CanonicalValueSpec[];
  subOverrides: SubOverrideSpec[];
  monthStartISO: string; // 'YYYY-MM-DD'
  monthEndISO: string; // 'YYYY-MM-DD' — exclusive upper bound (first of next month)
  /** Multi-sub filter (PageControlBar). Vacío o ausente = todas. */
  subAccountIds?: readonly string[];
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function buildTagCoverageQuery(args: BuildArgs): string {
  if (!ISO_DATE_RE.test(args.monthStartISO)) {
    throw new Error(`monthStartISO debe ser YYYY-MM-DD, recibido: ${args.monthStartISO}`);
  }
  if (!ISO_DATE_RE.test(args.monthEndISO)) {
    throw new Error(`monthEndISO debe ser YYYY-MM-DD, recibido: ${args.monthEndISO}`);
  }

  // Trigger guard on every key (throws if unsafe characters)
  args.contractKeys.forEach((k) => isKeyPresentNonEmptyExpr(k.name));

  const requiredKeys = args.contractKeys.filter((k) => k.isRequired);

  // Per-key aggregation: cost present (key non-empty) and cost canonical (value in catalog).
  const perKeyAgg = args.contractKeys
    .map((k) => {
      const presence = isKeyPresentNonEmptyExpr(k.name);
      const valExpr = jsonValueExpr(k.name);
      const cvForKey = args.canonicalValues.filter((cv) => cv.keyName === k.name);
      const canonicalCheck =
        cvForKey.length === 0
          ? presence // no declared values → any non-empty value counts
          : `(${presence} AND ${valExpr} IN (${cvForKey
              .map((cv) => `'${escapeSqlString(cv.valueName)}'`)
              .join(', ')}))`;
      return `
    SUM(CASE WHEN ${presence} THEN BilledCost ELSE 0 END) AS cost_present_${sanitize(k.name)},
    SUM(CASE WHEN ${canonicalCheck} THEN BilledCost ELSE 0 END) AS cost_canonical_${sanitize(k.name)}`;
    })
    .join(',');

  // "All required keys present" — respecting sub overrides (aflojada key not enforced).
  const requiredClauses = requiredKeys
    .map((k) => {
      const overrides = args.subOverrides.filter((o) => o.keyName === k.name && o.aflojaRequerida);
      const presence = isKeyPresentNonEmptyExpr(k.name);
      if (overrides.length === 0) {
        return presence;
      }
      const looseSubs = overrides.map((o) => `'${escapeSqlString(o.subAccountId)}'`).join(', ');
      return `(s.SubAccountId IN (${looseSubs}) OR ${presence})`;
    })
    .join(' AND ');

  // T-SQL en Fabric NO acepta `TRUE` como literal booleano en `CASE WHEN` —
  // tira error 4145 ("non-boolean type in context where a condition is
  // expected"). Usar `1 = 1` (idiomatic T-SQL para boolean true).
  // Bug reportado 2026-06-02 cuando el contrato del tenant tenía keys pero
  // ninguna `isRequired: true` → requiredClauses = '' → fallback a `TRUE` →
  // todo tag-quality crasheaba con "Algo salió mal" (digest `2408215426`).
  const coveragePred = requiredClauses || '1 = 1'; // no required keys → everything covered

  const selectColumns = ['SubAccountId'];
  if (perKeyAgg) selectColumns.push(perKeyAgg);
  selectColumns.push(`SUM(CASE WHEN ${coveragePred} THEN BilledCost ELSE 0 END) AS cost_covered`);
  selectColumns.push('SUM(BilledCost) AS cost_total');

  const subFilter =
    args.subAccountIds && args.subAccountIds.length > 0
      ? ` AND s.SubAccountId IN (${args.subAccountIds.map((id) => `'${escapeSqlString(id)}'`).join(', ')})`
      : '';

  return `
WITH recursos AS (
  SELECT
    s.SubAccountId,
    s.ServiceCategory,
    s.BilledCost,
    s.Tags_json
  FROM silver_focus_cost s
  WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'${subFilter}
)
SELECT
  ${selectColumns.join(',\n  ')}
FROM recursos s
GROUP BY SubAccountId
`.trim();
}

export interface TagCoverageRow {
  SubAccountId: string;
  cost_covered: number;
  cost_total: number;
  // dynamic: cost_present_<key>, cost_canonical_<key>
  [k: string]: string | number;
}

export async function runTagCoverage(args: BuildArgs): Promise<TagCoverageRow[]> {
  const sql = buildTagCoverageQuery(args);
  return fabricQuery<TagCoverageRow>(sql);
}

export interface SingleKeyCoverageArgs {
  keyName: string;
  monthStartISO: string; // 'YYYY-MM-DD' — first of target month
  /** Multi-sub filter. Vacío o ausente = todas. */
  subAccountIds?: readonly string[];
}

export interface SingleKeyCoverageRow {
  cobertura: number; // 0..1
  costMonth: number; // $ con esa key presente y value no vacío
}

export function buildSingleKeyCoverageQuery(args: SingleKeyCoverageArgs): string {
  if (!ISO_DATE_RE.test(args.monthStartISO)) {
    throw new Error(`monthStartISO debe ser YYYY-MM-DD, recibido: ${args.monthStartISO}`);
  }
  assertTagKeySafe(args.keyName);
  const subFilter =
    args.subAccountIds && args.subAccountIds.length > 0
      ? ` AND sub_account_id IN (${args.subAccountIds.map((id) => `'${escapeSqlString(id)}'`).join(', ')})`
      : '';
  // tag_key IN (X, '_untagged_'): denominador = total mes (X + untagged).
  // present = costo con tag_key=X AND tag_value!='' (filas con esa key y un value real).
  return `
SELECT
  SUM(CASE WHEN tag_key = '${escapeSqlString(args.keyName)}' AND tag_value <> '' THEN billed_cost ELSE 0 END) AS cost_present,
  SUM(billed_cost) AS cost_total
FROM monthly_spend_by_tag
WHERE tag_key IN ('${escapeSqlString(args.keyName)}', '_untagged_')
  AND billing_month = '${args.monthStartISO}'${subFilter}
`.trim();
}

export async function getSingleKeyCoverage(
  args: SingleKeyCoverageArgs,
): Promise<SingleKeyCoverageRow> {
  const sql = buildSingleKeyCoverageQuery(args);
  const rows = await fabricQuery<{ cost_present: number; cost_total: number }>(sql);
  const r = rows[0];
  const present = Number(r?.cost_present) || 0;
  const total = Number(r?.cost_total) || 0;
  return {
    cobertura: total === 0 ? 0 : present / total,
    costMonth: present,
  };
}
