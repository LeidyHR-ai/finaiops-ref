import { fabricQuery } from '@/lib/fabric/pool';
import { findColumn, isFocusColumn } from '@/lib/explorer/focus-columns';
import { GOLD_DAILY_COL } from '@/server/services/explorer';

const ESCAPE = (s: string) => s.replace(/[%_\\']/g, (m) => (m === "'" ? "''" : `\\${m}`));
const SQL_LITERAL = (s: string) => `'${s.replace(/'/g, "''")}'`;

/**
 * Devuelve los valores distintos que el filter popover usa para poblar el
 * dropdown de una dimensión.
 *
 * Para tag_key / tag_value: query contra `monthly_spend_by_tag` (full history,
 * más comprehensivo para sugerencias que daily). Si la dimensión es tag_value
 * Y hay un filtro activo sobre tag_key, scopear los valores a esos tag_keys
 * (UX más útil — ej: al filtrar tag_key='Application_Service', el dropdown de
 * tag_value muestra apps reales en vez de mezcla de todas las dimensiones).
 */
export async function listDimensionValues(
  column: string,
  q: string,
  activeFilters: Array<{ column: string; values: string[] }> = [],
): Promise<string[]> {
  if (!isFocusColumn(column)) {
    throw new Error(`Column "${column}" is not in FOCUS 1.0r2`);
  }
  const meta = findColumn(column);
  if (meta?.kind !== 'categorical') {
    throw new Error(`Column "${column}" is not a filterable dimension`);
  }

  // Tag dimensions: routing especial a monthly_spend_by_tag
  if (column === 'tag_key' || column === 'tag_value') {
    const where: string[] = [];
    if (q) where.push(`${column} LIKE '%${ESCAPE(q)}%'`);
    // Scoping contextual: tag_value se acota al/los tag_keys filtrados activamente
    if (column === 'tag_value') {
      const tagKeyFilter = activeFilters.find((f) => f.column === 'tag_key');
      if (tagKeyFilter && tagKeyFilter.values.length > 0) {
        const keyList = tagKeyFilter.values.map(SQL_LITERAL).join(',');
        where.push(`tag_key IN (${keyList})`);
      }
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const sql = `
      SELECT DISTINCT TOP 200 ${column} AS v
      FROM monthly_spend_by_tag
      ${whereClause}
      ORDER BY ${column}
    `;
    const rows = await fabricQuery<{ v: string | null }>(sql);
    return rows.map((r) => r.v).filter((v): v is string => v !== null);
  }

  // Default: columnas FOCUS standard / Azure extensions
  const useGold = column in GOLD_DAILY_COL;
  const sqlCol = useGold ? GOLD_DAILY_COL[column] : column;
  const table = useGold ? 'daily_spend_fact' : 'silver_focus_cost';
  const where = q ? `WHERE ${sqlCol} LIKE '%${ESCAPE(q)}%'` : '';
  const sql = `
    SELECT DISTINCT TOP 200 ${sqlCol} AS v
    FROM ${table}
    ${where}
    ORDER BY ${sqlCol}
  `;
  const rows = await fabricQuery<{ v: string | null }>(sql);
  return rows.map((r) => r.v).filter((v): v is string => v !== null);
}
