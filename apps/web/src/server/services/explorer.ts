import { fabricQuery } from '@/lib/fabric/pool';
import type { ExplorerQuery, ExplorerResult, ExplorerRow, QueryTable } from '@/lib/explorer/types';
import { findColumn, isFocusColumn } from '@/lib/explorer/focus-columns';

function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function quoteList(values: string[]): string {
  return values.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
}

// ─── Daily Gold mappings ────────────────────────────────────────────────────

const GOLD_DAILY_COL: Record<string, string> = {
  SubAccountId: 'sub_account_id',
  ServiceName: 'service_name',
  ServiceCategory: 'service_category',
  RegionId: 'region_id',
  ChargeCategory: 'charge_category',
  BillingCurrency: 'billing_currency',
};

const GOLD_DAILY_METRIC: Record<string, string> = {
  EffectiveCost: 'effective_cost',
  BilledCost: 'billed_cost',
};

// ─── Monthly Gold mappings ───────────────────────────────────────────────────

const MONTHLY_GOLD_COL: Record<string, string> = {
  SubAccountId: 'sub_account_id',
  ServiceName: 'service_name',
  ServiceCategory: 'service_category',
  ChargeCategory: 'charge_category',
  BillingCurrency: 'billing_currency',
};

const MONTHLY_METRIC: Record<string, string> = {
  EffectiveCost: 'effective_cost',
  BilledCost: 'billed_cost',
};

// ─── Routing helpers ─────────────────────────────────────────────────────────

function rangeDays(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

function canServeFromDailyGold(q: ExplorerQuery): boolean {
  if (q.granularity === 'month') return false;
  if (rangeDays(q.from, q.to) > 90) return false;
  const usedColumns = [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  );
  return usedColumns.every((c) => c in GOLD_DAILY_COL);
}

function canServeMonthlyGold(q: ExplorerQuery): boolean {
  if (q.granularity !== 'month') return false;
  if (q.groupBy === 'Tags') return false;
  const used = [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  );
  return used.every((c) => c in MONTHLY_GOLD_COL);
}

// ─── SQL builders ─────────────────────────────────────────────────────────────

function buildDailyGoldSql(q: ExplorerQuery): string {
  const metric = GOLD_DAILY_METRIC[q.metric];
  const groupCol = q.groupBy ? GOLD_DAILY_COL[q.groupBy] : 'NULL';
  const where: string[] = [
    `charge_period_start >= '${dateLit(q.from)}'`,
    `charge_period_start <= '${dateLit(q.to)}'`,
  ];
  for (const f of q.filters) {
    const col = GOLD_DAILY_COL[f.column];
    where.push(`${col} IN (${quoteList(f.values)})`);
  }
  const groupClause = q.groupBy ? `, ${groupCol}` : '';
  return `
    SELECT charge_period_start AS period,
           ${groupCol} AS category,
           SUM(${metric}) AS total
    FROM daily_spend_fact
    WHERE ${where.join(' AND ')}
    GROUP BY charge_period_start${groupClause}
    ORDER BY charge_period_start
  `;
}

function buildMonthlyGoldSql(q: ExplorerQuery): string {
  const groupCol = q.groupBy ? MONTHLY_GOLD_COL[q.groupBy] : 'NULL';
  const metric = MONTHLY_METRIC[q.metric];
  const where: string[] = [
    `billing_month >= '${dateLit(q.from)}'`,
    `billing_month <= '${dateLit(q.to)}'`,
  ];
  for (const f of q.filters) {
    where.push(`${MONTHLY_GOLD_COL[f.column]} IN (${quoteList(f.values)})`);
  }
  const groupClause = q.groupBy ? `, ${groupCol}` : '';
  return `
    SELECT billing_month AS period,
           ${groupCol} AS category,
           SUM(${metric}) AS total
    FROM monthly_spend_fact
    WHERE ${where.join(' AND ')}
    GROUP BY billing_month${groupClause}
    ORDER BY billing_month
  `;
}

function buildMonthlyTagSql(q: ExplorerQuery): string {
  const metric = MONTHLY_METRIC[q.metric];
  const where: string[] = [
    `billing_month >= '${dateLit(q.from)}'`,
    `billing_month <= '${dateLit(q.to)}'`,
  ];
  return `
    SELECT billing_month AS period,
           tag_key + '=' + tag_value AS category,
           SUM(${metric}) AS total
    FROM monthly_spend_by_tag
    WHERE ${where.join(' AND ')}
    GROUP BY billing_month, tag_key, tag_value
    ORDER BY billing_month
  `;
}

function buildSilverSql(q: ExplorerQuery): string {
  const groupCol = q.groupBy ?? 'NULL';
  const where: string[] = [
    `ChargePeriodStart >= '${dateLit(q.from)}'`,
    `ChargePeriodStart <= '${dateLit(q.to)}'`,
  ];
  for (const f of q.filters) where.push(`${f.column} IN (${quoteList(f.values)})`);
  const groupClause = q.groupBy ? `, ${groupCol}` : '';
  return `
    SELECT ChargePeriodStart AS period,
           ${groupCol} AS category,
           SUM(${q.metric}) AS total
    FROM silver_focus_cost
    WHERE ${where.join(' AND ')}
    GROUP BY ChargePeriodStart${groupClause}
    ORDER BY ChargePeriodStart
  `;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function runExplorerQuery(q: ExplorerQuery): Promise<ExplorerResult> {
  // Validate all referenced columns are in FOCUS 1.0r2
  for (const c of [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  )) {
    if (!isFocusColumn(c)) {
      throw new Error(`Column "${c}" is not in FOCUS 1.0r2`);
    }
    const col = findColumn(c);
    if (col?.monthlyOnly && q.granularity !== 'month') {
      throw new Error(`Column "${c}" only works at monthly granularity — use Tags with month`);
    }
  }

  // Route to the appropriate table
  let sql: string;
  let tableUsed: QueryTable;

  if (q.granularity === 'month' && q.groupBy === 'Tags') {
    sql = buildMonthlyTagSql(q);
    tableUsed = 'monthly_spend_by_tag';
  } else if (canServeMonthlyGold(q)) {
    sql = buildMonthlyGoldSql(q);
    tableUsed = 'monthly_spend_fact';
  } else if (canServeFromDailyGold(q)) {
    sql = buildDailyGoldSql(q);
    tableUsed = 'daily_spend_fact';
  } else {
    sql = buildSilverSql(q);
    tableUsed = 'silver_focus_cost';
  }

  const rows = await fabricQuery<{ period: Date; category: string | null; total: number }>(sql);
  const normalized: ExplorerRow[] = rows.map((r) => ({
    period: new Date(r.period).toISOString().slice(0, 10),
    category: r.category ?? null,
    total: Number(r.total),
  }));
  const categories = Array.from(
    new Set(normalized.map((r) => r.category).filter((c): c is string => c !== null)),
  );
  return { rows: normalized, categories, tableUsed, truncated: false };
}
