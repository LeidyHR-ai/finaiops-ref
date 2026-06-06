import { fabricQuery } from '../pool';
import { isKeyPresentNonEmptyExpr } from './tag-json';
import { escapeSqlString } from '@/lib/util/sql-strings';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface GovernanceTotalsArgs {
  requiredKeys: string[];
  monthStartISO: string;
  monthEndISO: string;
  subAccountId?: string;
}

export interface GovernanceTotalsRow {
  total: number;
  governed: number;
}

function validateDates(start: string, end: string): void {
  if (!ISO_DATE_RE.test(start)) {
    throw new Error(`monthStartISO debe ser YYYY-MM-DD, recibido: ${start}`);
  }
  if (!ISO_DATE_RE.test(end)) {
    throw new Error(`monthEndISO debe ser YYYY-MM-DD, recibido: ${end}`);
  }
}

export function buildGovernanceTotalsQuery(args: GovernanceTotalsArgs): string {
  validateDates(args.monthStartISO, args.monthEndISO);
  args.requiredKeys.forEach((k) => isKeyPresentNonEmptyExpr(k));

  const subFilter = args.subAccountId
    ? ` AND s.SubAccountId = '${escapeSqlString(args.subAccountId)}'`
    : '';

  if (args.requiredKeys.length === 0) {
    return `
SELECT
  SUM(BilledCost) AS total,
  CAST(0 AS FLOAT) AS governed
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'${subFilter}
`.trim();
  }

  const allPresent = args.requiredKeys.map((k) => isKeyPresentNonEmptyExpr(k)).join(' AND ');
  return `
SELECT
  SUM(BilledCost) AS total,
  SUM(CASE WHEN (${allPresent}) THEN BilledCost ELSE 0 END) AS governed
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'${subFilter}
`.trim();
}

export async function getGovernanceTotals(
  args: GovernanceTotalsArgs,
): Promise<GovernanceTotalsRow> {
  const sql = buildGovernanceTotalsQuery(args);
  const rows = await fabricQuery<{ total: number | null; governed: number | null }>(sql);
  const first = rows[0];
  return {
    total: Number(first?.total) || 0,
    governed: Number(first?.governed) || 0,
  };
}

export interface KeyPresenceAmountArgs {
  key: string;
  monthStartISO: string;
  monthEndISO: string;
  subAccountId?: string;
}

export function buildKeyPresenceAmountQuery(args: KeyPresenceAmountArgs): string {
  validateDates(args.monthStartISO, args.monthEndISO);
  const presenceExpr = isKeyPresentNonEmptyExpr(args.key);

  const subFilter = args.subAccountId
    ? ` AND s.SubAccountId = '${escapeSqlString(args.subAccountId)}'`
    : '';

  return `
SELECT
  SUM(CASE WHEN ${presenceExpr} THEN BilledCost ELSE 0 END) AS amount
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'${subFilter}
`.trim();
}

export async function getKeyPresenceAmount(args: KeyPresenceAmountArgs): Promise<number> {
  const sql = buildKeyPresenceAmountQuery(args);
  const rows = await fabricQuery<{ amount: number | null }>(sql);
  return Number(rows[0]?.amount) || 0;
}
