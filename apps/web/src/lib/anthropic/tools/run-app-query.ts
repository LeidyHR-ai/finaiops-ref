import { sql as drizzleSql } from 'drizzle-orm';
import { getDb } from '@/lib/postgres/client';
import { guardSql } from '@/lib/sql-guard';
import type { ToolDefinition } from './types';

export const runAppQueryTool: ToolDefinition = {
  name: 'run_app_query',
  description:
    'Execute a SELECT statement against the application Postgres database (read-only). Use whitelisted tables only.',
  input_schema: {
    type: 'object',
    properties: {
      sql: { type: 'string', description: 'A PostgreSQL SELECT statement' },
      label: { type: 'string' },
    },
    required: ['sql', 'label'],
  },
  async handler(input) {
    const sqlIn = String(input.sql ?? '');
    const label = String(input.label ?? 'unlabeled');
    const guarded = guardSql(sqlIn, { target: 'app', maxRows: 100_000 });
    if (!guarded.ok) return { error: `SQL rejected: ${guarded.reason}` };

    try {
      const db = await getDb();
      const result = await db.execute(drizzleSql.raw(guarded.sql));
      return { label, rows: result.rows.slice(0, 1000), totalRows: result.rows.length };
    } catch (e) {
      return { error: `Execution failed: ${(e as Error).message}` };
    }
  },
};
