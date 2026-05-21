import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mutable mock query so each test can decide whether to succeed or throw.
// Declared at module-level because `vi.mock` factories cannot reference
// outer scope variables created later in the file.
const queryImpl = vi.fn();

vi.mock('mssql', () => {
  class MockConnectionPool {
    public connected = false;
    public config: unknown;
    constructor(cfg: unknown) {
      this.config = cfg;
    }
    async connect() {
      this.connected = true;
      return this;
    }
    request() {
      return { query: queryImpl };
    }
    async close() {
      this.connected = false;
    }
  }
  return { default: { ConnectionPool: MockConnectionPool } };
});

vi.mock('../../src/lib/secrets', () => ({
  loadSecrets: async () => ({
    fabric: {
      clientId: 'c',
      clientSecret: 's',
      tenantId: 't',
      sqlEndpoint: 'sql.endpoint',
    },
    postgres: '',
    anthropic: '',
    nextAuth: { secret: '', azureClientSecret: '' },
  }),
}));

function eloginError(): Error & { code: string } {
  const err = new Error("Login failed for user '<token-identified principal>'.") as Error & {
    code: string;
  };
  err.code = 'ELOGIN';
  return err;
}

describe('fabric pool', () => {
  beforeEach(() => {
    vi.resetModules();
    queryImpl.mockReset();
    queryImpl.mockImplementation(async () => ({ recordset: [{ x: 42 }] }));
  });

  it('returns rows from a query', async () => {
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    const rows = await fabricQuery<{ x: number }>('SELECT 1 AS x');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.x).toBe(42);
  });

  // El access token AAD generado a partir del clientSecret tiene TTL ~1h.
  // El driver mssql lo cachea pero NO lo refresca proactivamente; tras
  // inactividad larga la próxima query falla con ELOGIN. Caso reproducido
  // en prod el 2026-05-21 (digest 4076750183, gap de 6h desde el boot).
  it('retries once on ELOGIN and returns rows on the retry', async () => {
    let attempt = 0;
    queryImpl.mockImplementation(async () => {
      attempt++;
      if (attempt === 1) throw eloginError();
      return { recordset: [{ x: 100 }] };
    });
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    const rows = await fabricQuery<{ x: number }>('SELECT 1');
    expect(attempt).toBe(2);
    expect(rows[0]?.x).toBe(100);
  });

  // Errores que NO son ELOGIN (timeout, RBAC quitado, query inválida) no
  // deben silenciarse con un retry — el error debe propagar tal cual para
  // que la capa superior decida.
  it('does NOT retry on non-ELOGIN errors', async () => {
    queryImpl.mockImplementation(async () => {
      throw new Error('Timeout: Request failed to complete in 30000ms');
    });
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    await expect(fabricQuery('SELECT 1')).rejects.toThrow(/Timeout/);
    expect(queryImpl).toHaveBeenCalledTimes(1);
  });

  // Si el segundo intento también falla con ELOGIN (SP realmente roto, RBAC
  // quitado, secret rotado mal), no se reintenta de nuevo — el error sale
  // visible en lugar de loopear silenciosamente.
  it('stops after one retry: second ELOGIN propagates', async () => {
    queryImpl.mockImplementation(async () => {
      throw eloginError();
    });
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    await expect(fabricQuery('SELECT 1')).rejects.toMatchObject({ code: 'ELOGIN' });
    expect(queryImpl).toHaveBeenCalledTimes(2);
  });
});
