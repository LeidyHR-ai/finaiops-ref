import { fabricQuery } from '@/lib/fabric/pool';
import { findColumn, isFocusColumn } from '@/lib/explorer/focus-columns';

const GOLD_SNAKE: Record<string, string> = {
  SubAccountId: 'sub_account_id',
  ServiceName: 'service_name',
  ServiceCategory: 'service_category',
  RegionId: 'region_id',
  ChargeCategory: 'charge_category',
  BillingCurrency: 'billing_currency',
};

export async function listDimensionValues(column: string, q: string): Promise<string[]> {
  if (!isFocusColumn(column)) {
    throw new Error(`Column "${column}" is not in FOCUS 1.0r2`);
  }
  const meta = findColumn(column);
  if (meta?.kind !== 'categorical') {
    throw new Error(`Column "${column}" is not a filterable dimension`);
  }
  const escaped = q.replace(/[%_\\']/g, (m) => (m === "'" ? "''" : `\\${m}`));
  const useGold = column in GOLD_SNAKE;
  const sqlCol = useGold ? GOLD_SNAKE[column] : column;
  const table = useGold ? 'daily_spend_fact' : 'silver_focus_cost';
  const where = q ? `WHERE ${sqlCol} LIKE '%${escaped}%'` : '';
  const sql = `
    SELECT DISTINCT TOP 200 ${sqlCol} AS v
    FROM ${table}
    ${where}
    ORDER BY ${sqlCol}
  `;
  const rows = await fabricQuery<{ v: string | null }>(sql);
  return rows.map((r) => r.v).filter((v): v is string => v !== null);
}
