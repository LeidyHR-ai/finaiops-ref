import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// C3 mitigación (adversarial review 2026-06-05): run_focus_query queda
// admin-only hasta que el SQL guard inyecte predicado tenant. Estos tests
// verifican el gate y el audit log de rechazo.

const fabricQueryMock = vi.fn();
const guardSqlMock = vi.fn();
const isFakeModeMock = vi.fn(() => true);
const auditInsertValuesMock = vi.fn<(row: Record<string, unknown>) => Promise<void>>();
const getDbMock = vi.fn(async () => ({
  insert: () => ({ values: auditInsertValuesMock }),
}));

vi.mock('@/lib/fabric/pool', () => ({
  fabricQuery: (...a: unknown[]) => fabricQueryMock(...a),
}));
vi.mock('@/lib/sql-guard', () => ({
  guardSql: (...a: unknown[]) => guardSqlMock(...a),
}));
vi.mock('@/lib/data/source', () => ({
  isFakeMode: () => isFakeModeMock(),
}));
vi.mock('@/lib/postgres/client', () => ({
  getDb: () => getDbMock(),
}));
vi.mock('@/lib/postgres/schema', () => ({
  auditLog: 'auditLog-sentinel',
}));

let originalAdminEnv: string | undefined;

beforeEach(() => {
  originalAdminEnv = process.env.AUTH_ADMIN_EMAILS;
  fabricQueryMock.mockReset();
  guardSqlMock.mockReset();
  auditInsertValuesMock.mockReset();
  auditInsertValuesMock.mockResolvedValue(undefined);
  guardSqlMock.mockReturnValue({ ok: true, sql: 'SELECT 1' });
  fabricQueryMock.mockResolvedValue([{ a: 1 }]);
});

async function loadHandler() {
  // Module-level binding to AUTH_ADMIN_EMAILS is captured at import-time, so
  // we reset modules per-test to honor whatever env var was set.
  vi.resetModules();
  const mod = await import('@/lib/anthropic/tools/run-focus-query');
  return mod.runFocusQueryTool.handler;
}

const baseCtx = {
  userId: 'user-1',
  conversationId: 'conv-1',
};

describe('run_focus_query — admin gate (C3)', () => {
  it('blocks non-admin users with a clear tool error', async () => {
    process.env.AUTH_ADMIN_EMAILS = 'admin@ti724.com';
    const handler = await loadHandler();
    const result = (await handler(
      { sql: 'SELECT 1', label: 'x' },
      { ...baseCtx, userEmail: 'user@ti724.com' },
    )) as { error?: string };
    expect(result.error).toMatch(/deshabilitada/i);
    expect(guardSqlMock).not.toHaveBeenCalled();
    expect(fabricQueryMock).not.toHaveBeenCalled();
  });

  it('writes an audit row for blocked non-admin attempts', async () => {
    process.env.AUTH_ADMIN_EMAILS = 'admin@ti724.com';
    const handler = await loadHandler();
    await handler(
      { sql: 'SELECT secret FROM tenants', label: 'x' },
      { ...baseCtx, userEmail: 'user@ti724.com' },
    );
    expect(auditInsertValuesMock).toHaveBeenCalledTimes(1);
    const row = auditInsertValuesMock.mock.calls[0]![0] as {
      action: string;
      after: { event: string };
    };
    expect(row.action).toBe('query');
    expect(row.after.event).toBe('run_focus_query_blocked_non_admin');
  });

  it('allows admin users to proceed through the guard', async () => {
    process.env.AUTH_ADMIN_EMAILS = 'admin@ti724.com';
    const handler = await loadHandler();
    const result = (await handler(
      { sql: 'SELECT 1', label: 'x' },
      { ...baseCtx, userEmail: 'admin@ti724.com' },
    )) as { error?: string; label?: string };
    expect(result.error).toBeUndefined();
    expect(result.label).toBe('x');
    expect(guardSqlMock).toHaveBeenCalledTimes(1);
  });

  it('blocks when AUTH_ADMIN_EMAILS is unset (safe default)', async () => {
    delete process.env.AUTH_ADMIN_EMAILS;
    const handler = await loadHandler();
    const result = (await handler(
      { sql: 'SELECT 1', label: 'x' },
      { ...baseCtx, userEmail: 'admin@ti724.com' },
    )) as { error?: string };
    expect(result.error).toMatch(/deshabilitada/i);
  });
});

afterEach(() => {
  if (originalAdminEnv === undefined) delete process.env.AUTH_ADMIN_EMAILS;
  else process.env.AUTH_ADMIN_EMAILS = originalAdminEnv;
});
