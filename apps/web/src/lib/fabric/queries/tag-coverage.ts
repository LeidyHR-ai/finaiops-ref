import { jsonValueExpr, isKeyPresentNonEmptyExpr } from './tag-json';
import { fabricQuery } from '../pool';
import { escapeSqlString } from '@/lib/util/sql-strings';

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

  const coveragePred = requiredClauses || 'TRUE'; // no required keys → everything covered

  const selectColumns = ['SubAccountId'];
  if (perKeyAgg) selectColumns.push(perKeyAgg);
  selectColumns.push(`SUM(CASE WHEN ${coveragePred} THEN BilledCost ELSE 0 END) AS cost_covered`);
  selectColumns.push('SUM(BilledCost) AS cost_total');

  return `
WITH recursos AS (
  SELECT
    s.SubAccountId,
    s.ServiceCategory,
    s.BilledCost,
    s.Tags_json
  FROM silver_focus_cost s
  WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'
)
SELECT
  ${selectColumns.join(',\n  ')}
FROM recursos s
GROUP BY SubAccountId
`.trim();
}

export function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_]/g, '_');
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
