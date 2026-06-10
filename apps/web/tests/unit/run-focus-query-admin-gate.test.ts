import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// El lockdown admin-only sobre run_focus_query era mitigación de C3 (adversarial
// review 2026-06-05) válida solo para Modelo A — Container App sirviendo
// múltiples tenants donde un query mal filtrado podía leakar cross-tenant.
// Bajo Modelo B (deploy = tenant boundary, activo 2026-06-06+) el guard es
// over-cautious. Desde 2026-06-09 el guard corre solo cuando
// CHAT_RUN_QUERY_LOCKDOWN=true; default abierto a todos los autenticados.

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
let originalLockdownEnv: string | undefined;

beforeEach(() => {
  originalAdminEnv = process.env.AUTH_ADMIN_EMAILS;
  originalLockdownEnv = process.env.CHAT_RUN_QUERY_LOCKDOWN;
  delete process.env.CHAT_RUN_QUERY_LOCKDOWN;
  fabricQueryMock.mockReset();
  guardSqlMock.mockReset();
  auditInsertValuesMock.mockReset();
  auditInsertValuesMock.mockResolvedValue(undefined);
  guardSqlMock.mockReturnValue({ ok: true, sql: 'SELECT 1' });
  fabricQueryMock.mockResolvedValue([{ a: 1 }]);
});

afterEach(() => {
  if (originalAdminEnv === undefined) delete process.env.AUTH_ADMIN_EMAILS;
  else process.env.AUTH_ADMIN_EMAILS = originalAdminEnv;
  if (originalLockdownEnv === undefined) delete process.env.CHAT_RUN_QUERY_LOCKDOWN;
  else process.env.CHAT_RUN_QUERY_LOCKDOWN = originalLockdownEnv;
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

describe('run_focus_query — default (Modelo B, lockdown off)', () => {
  it('lets any authenticated user execute the query', async () => {
    process.env.AUTH_ADMIN_EMAILS = 'admin@ti724.com';
    const handler = await loadHandler();
    const result = (await handler(
      { sql: 'SELECT 1', label: 'x' },
      { ...baseCtx, userEmail: 'finops-lead@ti724.com' },
    )) as { error?: string; label?: string };
    expect(result.error).toBeUndefined();
    expect(result.label).toBe('x');
    expect(guardSqlMock).toHaveBeenCalledTimes(1);
  });

  it('audits the executed query with event=run_focus_query_executed', async () => {
    process.env.AUTH_ADMIN_EMAILS = 'admin@ti724.com';
    const handler = await loadHandler();
    await handler(
      { sql: 'SELECT 1', label: 'spend-mtd' },
      { ...baseCtx, userEmail: 'finops-lead@ti724.com' },
    );
    expect(auditInsertValuesMock).toHaveBeenCalledTimes(1);
    const row = auditInsertValuesMock.mock.calls[0]![0] as {
      action: string;
      after: { event: string; label: string };
    };
    expect(row.action).toBe('query');
    expect(row.after.event).toBe('run_focus_query_executed');
    expect(row.after.label).toBe('spend-mtd');
  });
});

describe('run_focus_query — CHAT_RUN_QUERY_LOCKDOWN=true (Modelo A re-habilitado)', () => {
  it('blocks non-admin users with a clear tool error', async () => {
    process.env.AUTH_ADMIN_EMAILS = 'admin@ti724.com';
    process.env.CHAT_RUN_QUERY_LOCKDOWN = 'true';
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
    process.env.CHAT_RUN_QUERY_LOCKDOWN = 'true';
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
    process.env.CHAT_RUN_QUERY_LOCKDOWN = 'true';
    const handler = await loadHandler();
    const result = (await handler(
      { sql: 'SELECT 1', label: 'x' },
      { ...baseCtx, userEmail: 'admin@ti724.com' },
    )) as { error?: string; label?: string };
    expect(result.error).toBeUndefined();
    expect(result.label).toBe('x');
    expect(guardSqlMock).toHaveBeenCalledTimes(1);
  });

  it('blocks when AUTH_ADMIN_EMAILS is unset (safe default of isAdminEmail)', async () => {
    delete process.env.AUTH_ADMIN_EMAILS;
    process.env.CHAT_RUN_QUERY_LOCKDOWN = 'true';
    const handler = await loadHandler();
    const result = (await handler(
      { sql: 'SELECT 1', label: 'x' },
      { ...baseCtx, userEmail: 'admin@ti724.com' },
    )) as { error?: string };
    expect(result.error).toMatch(/deshabilitada/i);
  });
});
