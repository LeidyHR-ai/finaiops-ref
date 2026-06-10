import { fabricQuery } from '@/lib/fabric/pool';
import { guardSql } from '@/lib/sql-guard';
import { getDb } from '@/lib/postgres/client';
import { auditLog } from '@/lib/postgres/schema';
import { isFakeMode } from '@/lib/data/source';
import { isAdminEmail } from '@/lib/auth/is-admin';
import type { ToolDefinition } from './types';

// Bajo Modelo B (deploy = tenant boundary) el lockdown admin-only no aporta
// seguridad — todos los usuarios autenticados del deploy son del mismo tenant.
// `CHAT_RUN_QUERY_LOCKDOWN=true` re-habilita el guard original cuando se
// retome Modelo A (workspace compartido con filtrado in-code, ~2026-10-06).

export const runFocusQueryTool: ToolDefinition = {
  name: 'run_focus_query',
  description:
    'Execute a SELECT statement against the FOCUS data layer (Fabric SQL endpoint). Read-only.',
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
    const lockdownEnabled = process.env.CHAT_RUN_QUERY_LOCKDOWN === 'true';
    if (lockdownEnabled && !isAdminEmail(ctx.userEmail)) {
      try {
        const db = await getDb();
        await db.insert(auditLog).values({
          userId: ctx.userId,
          entityType: 'tool:run_focus_query',
          entityId: ctx.conversationId,
          action: 'query',
          after: {
            event: 'run_focus_query_blocked_non_admin',
            attemptedSqlLength: String(input.sql ?? '').length,
          },
        });
      } catch {
        // Audit log failures shouldn't break the chat. Log will surface elsewhere.
      }
      return {
        error:
          'Esta función está temporalmente deshabilitada hasta que el aislamiento multi-tenant esté completo.',
      };
    }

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
            event: 'run_focus_query_executed',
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
