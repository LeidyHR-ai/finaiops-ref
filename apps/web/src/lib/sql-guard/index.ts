import { Parser } from 'node-sql-parser';

const FABRIC_WHITELIST = new Set([
  'silver_focus_cost',
  'daily_spend_fact',
  'daily_spend_by_tag',
  'daily_anomaly_baseline',
  'monthly_spend_fact',
  'monthly_spend_by_tag',
  'monthly_commitment',
  'monthly_marketplace',
  'monthly_invoice',
  'monthly_unit_cost',
  'monthly_savings_rate',
  'monthly_carbon_per_spend',
  'dim_sub_account',
]);

const APP_WHITELIST = new Set([
  'users',
  'dashboards',
  'dashboard_charts',
  'conversations',
  'messages',
  'generated_charts',
  'consistency_findings',
  'tag_quality_runs',
  'tag_validation_rules',
  'saved_filters',
  'audit_log',
]);

const FORBIDDEN_KEYWORDS = [
  'xp_cmdshell',
  'openrowset',
  'openquery',
  'sp_executesql',
  'exec ',
  'execute ',
];

export type GuardTarget = 'fabric' | 'app';

export interface GuardOptions {
  target: GuardTarget;
  maxRows?: number;
}

export type GuardResult = { ok: true; sql: string } | { ok: false; reason: string };

export function guardSql(sql: string, opts: GuardOptions): GuardResult {
  const lower = sql.toLowerCase();
  for (const kw of FORBIDDEN_KEYWORDS) {
    if (lower.includes(kw)) return { ok: false, reason: `Forbidden keyword: ${kw.trim()}` };
  }

  const parser = new Parser();
  let ast;
  try {
    ast = parser.astify(sql, {
      database: opts.target === 'fabric' ? 'transactsql' : 'postgresql',
    });
  } catch (e) {
    return { ok: false, reason: `Parse error: ${(e as Error).message}` };
  }

  const stmts = Array.isArray(ast) ? ast : [ast];
  for (const stmt of stmts) {
    const type = (stmt as { type?: string }).type;
    if (type !== 'select') return { ok: false, reason: `Only SELECT allowed (got ${type})` };
  }

  const tablesSeen = collectTables(ast);
  const whitelist = opts.target === 'fabric' ? FABRIC_WHITELIST : APP_WHITELIST;
  for (const t of tablesSeen) {
    if (!whitelist.has(t.toLowerCase())) {
      return { ok: false, reason: `Table not allowed: ${t}` };
    }
  }

  const maxRows = opts.maxRows ?? 100_000;
  let safeSql = sql.trim();
  if (opts.target === 'fabric') {
    // Enforce TOP <= maxRows. Si el modelo generó SELECT TOP 1000000000 ...,
    // lo reemplazamos por el cap. Si no hay TOP, lo inyectamos.
    const topMatch = safeSql.match(/\btop\s+(\d+)/i);
    if (topMatch) {
      const declared = Number(topMatch[1]);
      if (Number.isFinite(declared) && declared > maxRows) {
        safeSql = safeSql.replace(/\btop\s+\d+/i, `TOP ${maxRows}`);
      }
    } else {
      safeSql = safeSql.replace(/^select\s+/i, `SELECT TOP ${maxRows} `);
    }
  }
  if (opts.target === 'app') {
    const limitMatch = safeSql.match(/\blimit\s+(\d+)/i);
    if (limitMatch) {
      const declared = Number(limitMatch[1]);
      if (Number.isFinite(declared) && declared > maxRows) {
        safeSql = safeSql.replace(/\blimit\s+\d+/i, `LIMIT ${maxRows}`);
      }
    } else {
      safeSql = safeSql.replace(/;?\s*$/, ` LIMIT ${maxRows}`);
    }
  }
  return { ok: true, sql: safeSql };
}

function collectTables(ast: unknown): string[] {
  const tables: string[] = [];
  const visit = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      n.forEach(visit);
      return;
    }
    const obj = n as Record<string, unknown>;
    if (typeof obj.table === 'string') tables.push(obj.table);
    for (const k of Object.keys(obj)) visit(obj[k]);
  };
  visit(ast);
  return tables;
}
