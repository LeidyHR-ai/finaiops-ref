import { fabricQuery } from '@/lib/fabric/pool';
import { findColumn, isFocusColumn } from '@/lib/explorer/focus-columns';
import { GOLD_DAILY_COL } from '@/server/services/explorer';

export async function listDimensionValues(column: string, q: string): Promise<string[]> {
  if (!isFocusColumn(column)) {
    throw new Error(`Column "${column}" is not in FOCUS 1.0r2`);
  }
  const meta = findColumn(column);
  if (meta?.kind !== 'categorical') {
    throw new Error(`Column "${column}" is not a filterable dimension`);
  }
  const escaped = q.replace(/[%_\\']/g, (m) => (m === "'" ? "''" : `\\${m}`));
  const useGold = column in GOLD_DAILY_COL;
  const sqlCol = useGold ? GOLD_DAILY_COL[column] : column;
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
