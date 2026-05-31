import { fabricQuery } from '../pool';
import { isKeyPresentNonEmptyExpr } from './tag-json';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface QuickWinsArgs {
  requiredKeys: string[];
  monthStartISO: string;
  monthEndISO: string; // 'YYYY-MM-DD' — exclusive upper bound (first of next month)
}

export interface QuickWinRow {
  ServiceCategory: string;
  cost_total: number;
  cost_missing: number;
}

export function buildQuickWinsQuery(args: QuickWinsArgs): string {
  if (!ISO_DATE_RE.test(args.monthStartISO)) {
    throw new Error(`monthStartISO debe ser YYYY-MM-DD, recibido: ${args.monthStartISO}`);
  }
  if (!ISO_DATE_RE.test(args.monthEndISO)) {
    throw new Error(`monthEndISO debe ser YYYY-MM-DD, recibido: ${args.monthEndISO}`);
  }
  // Trigger guards — isKeyPresentNonEmptyExpr throws on unsafe key names
  args.requiredKeys.forEach((k) => isKeyPresentNonEmptyExpr(k));

  if (args.requiredKeys.length === 0) {
    return `
SELECT TOP 5
  ServiceCategory,
  SUM(BilledCost) AS cost_total,
  0 AS cost_missing
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'
GROUP BY ServiceCategory
ORDER BY cost_total DESC
`.trim();
  }

  const allPresent = args.requiredKeys.map((k) => isKeyPresentNonEmptyExpr(k)).join(' AND ');
  return `
SELECT TOP 5
  ServiceCategory,
  SUM(BilledCost) AS cost_total,
  SUM(CASE WHEN NOT (${allPresent}) THEN BilledCost ELSE 0 END) AS cost_missing
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'
GROUP BY ServiceCategory
HAVING SUM(CASE WHEN NOT (${allPresent}) THEN BilledCost ELSE 0 END) > 0
ORDER BY cost_missing DESC
`.trim();
}

export async function runQuickWins(args: QuickWinsArgs): Promise<QuickWinRow[]> {
  const sql = buildQuickWinsQuery(args);
  return fabricQuery<QuickWinRow>(sql);
}
