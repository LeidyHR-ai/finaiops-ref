import { fabricQuery } from '@/lib/fabric/pool';
import { guardSql } from '@/lib/sql-guard';
import { getDb } from '@/lib/postgres/client';
import { auditLog } from '@/lib/postgres/schema';
import { isFakeMode } from '@/lib/data/source';
import type { ToolDefinition } from './types';

export const runFocusQueryTool: ToolDefinition = {
  name: 'run_focus_query',
  description:
    'Execute a SELECT statement against the FOCUS data layer (Fabric SQL endpoint). Read-only. Use whitelisted tables only.',
  input_schema: {
    type: 'object',
    properties: {
      sql: { type: 'string', description: 'A T-SQL SELECT statement' },
      label: {
        type: 'string',
        description: 'Short label to identify this result in subsequent steps',
      },
    },
    required: ['sql', 'label'],
  },
  async handler(input, ctx) {
    const sqlIn = String(input.sql ?? '');
    const label = String(input.label ?? 'unlabeled');
    const guarded = guardSql(sqlIn, { target: 'fabric', maxRows: 100_000 });
    if (!guarded.ok) return { error: `SQL rejected: ${guarded.reason}` };

    const start = Date.now();
    try {
      const rows = isFakeMode() ? [] : await fabricQuery(guarded.sql);
      const duration = Date.now() - start;
      try {
        const db = await getDb();
        await db.insert(auditLog).values({
          userId: ctx.userId,
          entityType: 'query',
          entityId: ctx.conversationId,
          action: 'query',
          after: {
            sql: guarded.sql,
            label,
            duration_ms: duration,
            rows: rows.length,
            target: 'fabric',
          },
        });
      } catch {
        // Audit log failures shouldn't break the chat. Log will surface elsewhere.
      }
      return {
        label,
        rows: rows.slice(0, 1000),
        totalRows: rows.length,
        durationMs: duration,
        ...(isFakeMode()
          ? { note: 'USE_FAKE_DATA mode — query was guarded but not executed' }
          : {}),
      };
    } catch (e) {
      return { error: `Execution failed: ${(e as Error).message}` };
    }
  },
};
