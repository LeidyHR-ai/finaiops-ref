import { assertTagKeySafe } from '@/lib/tag-quality/tag-key-safe';
import { fabricQuery } from '../pool';
import { escapeSqlString } from '@/lib/util/sql-strings';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface TagSpendRow {
  periodStart: string;
  subId: string;
  tagKey: string;
  costWithValue: number;
  costTotal: number;
}

export interface TagSpendEvolutionArgs {
  contractKeys: string[];
  startISO: string;
  endISO: string;
  /**
   * Multi-sub filter (consistente con PageControlBar). Vacío o ausente = todas.
   * Si se pasan IDs, genera `AND sub_account_id IN (...)`.
   */
  subAccountIds?: readonly string[];
}

function assertDateISO(label: string, v: string) {
  if (!ISO_DATE_RE.test(v)) {
    throw new Error(`${label} debe ser YYYY-MM-DD, recibido: ${v}`);
  }
}

function buildKeysList(contractKeys: string[]): string {
  contractKeys.forEach(assertTagKeySafe);
  const literals = contractKeys.map((k) => `'${escapeSqlString(k)}'`).join(', ');
  return `${literals}, '_untagged_'`;
}

function subFilterSql(subAccountIds?: readonly string[]): string {
  if (!subAccountIds || subAccountIds.length === 0) return '';
  const escaped = subAccountIds.map((id) => `'${escapeSqlString(id)}'`).join(', ');
  return `  AND sub_account_id IN (${escaped})\n`;
}

function buildEvolutionSql(opts: {
  fromTable: string;
  dateColumn: string;
  args: TagSpendEvolutionArgs;
}): string {
  const { fromTable, dateColumn, args } = opts;
  assertDateISO('startISO', args.startISO);
  assertDateISO('endISO', args.endISO);
  const keysList = buildKeysList(args.contractKeys);

  return `SELECT
  ${dateColumn} AS period_start,
  sub_account_id AS sub_id,
  tag_key,
  SUM(CASE WHEN tag_value IS NOT NULL AND tag_value <> '' THEN billed_cost ELSE 0 END) AS cost_with_value,
  SUM(billed_cost) AS cost_total
FROM ${fromTable}
WHERE ${dateColumn} >= '${args.startISO}'
  AND ${dateColumn} <= '${args.endISO}'
  AND tag_key IN (${keysList})
${subFilterSql(args.subAccountIds)}GROUP BY ${dateColumn}, sub_account_id, tag_key
ORDER BY ${dateColumn}, sub_account_id`;
}

export function buildMonthlyTagSpendQuery(args: TagSpendEvolutionArgs): string {
  return buildEvolutionSql({
    fromTable: 'monthly_spend_by_tag',
    dateColumn: 'billing_month',
    args,
  });
}

export function buildDailyTagSpendQuery(args: TagSpendEvolutionArgs): string {
  return buildEvolutionSql({
    fromTable: 'daily_spend_by_tag',
    dateColumn: 'charge_period_start',
    args,
  });
}

interface RawRow {
  period_start: string | Date;
  sub_id: string;
  tag_key: string;
  cost_with_value: number | string;
  cost_total: number | string;
}

function normalizeRow(r: RawRow): TagSpendRow {
  const periodStart =
    r.period_start instanceof Date
      ? r.period_start.toISOString().slice(0, 10)
      : String(r.period_start).slice(0, 10);
  return {
    periodStart,
    subId: r.sub_id,
    tagKey: r.tag_key,
    costWithValue: Number(r.cost_with_value),
    costTotal: Number(r.cost_total),
  };
}

export async function getMonthlyTagSpend(args: TagSpendEvolutionArgs): Promise<TagSpendRow[]> {
  const sql = buildMonthlyTagSpendQuery(args);
  const rows = await fabricQuery<RawRow>(sql);
  return rows.map(normalizeRow);
}

export async function getDailyTagSpend(args: TagSpendEvolutionArgs): Promise<TagSpendRow[]> {
  const sql = buildDailyTagSpendQuery(args);
  const rows = await fabricQuery<RawRow>(sql);
  return rows.map(normalizeRow);
}
