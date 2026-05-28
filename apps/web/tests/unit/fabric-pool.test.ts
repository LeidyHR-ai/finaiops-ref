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

function abortedError(): Error {
  // Patrón observado en prod (digest 4034533381, 26-28 mayo). El error llega
  // sin `code` estructurado — solo el message dice 'aborted'. Viene de
  // AbortSignal en la capa fetch/stream del driver cuando la reconexión +
  // auth + query supera el requestTimeout (30s) tras idle largo.
  return new Error('aborted');
}

function withCode(code: string, msg = 'transient'): Error & { code: string } {
  const err = new Error(msg) as Error & { code: string };
  err.code = code;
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

  // Bug observado en prod 26-28 mayo (digest 4034533381, ~12-13 UTC =
  // hora apertura Colombia tras 10h+ idle nocturno). El driver mssql tarda
  // > 30s reconectando + autenticando + ejecutando → AbortSignal corta.
  // El error llega SIN code, solo el message 'aborted'. El retry debe
  // detectarlo igual.
  it('retries once on "aborted" (message-only, no code)', async () => {
    let attempt = 0;
    queryImpl.mockImplementation(async () => {
      attempt++;
      if (attempt === 1) throw abortedError();
      return { recordset: [{ x: 200 }] };
    });
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    const rows = await fabricQuery<{ x: number }>('SELECT 1');
    expect(attempt).toBe(2);
    expect(rows[0]?.x).toBe(200);
  });

  // Cobertura defensiva: otros códigos transient comunes del driver mssql
  // tras pool stale. No observados aún en prod pero del mismo shape — el
  // patrón "primera query post-idle falla, segunda funciona" no debería
  // requerir reportar el bug otra vez.
  it.each(['ETIMEOUT', 'ECONNRESET', 'ECONNCLOSED', 'EPIPE'])(
    'retries once on %s code',
    async (code) => {
      let attempt = 0;
      queryImpl.mockImplementation(async () => {
        attempt++;
        if (attempt === 1) throw withCode(code);
        return { recordset: [{ x: 300 }] };
      });
      const { fabricQuery } = await import('../../src/lib/fabric/pool');
      const rows = await fabricQuery<{ x: number }>('SELECT 1');
      expect(attempt).toBe(2);
      expect(rows[0]?.x).toBe(300);
    },
  );

  // Errores que NO son transient (query SQL inválida, RBAC quitado, etc.)
  // no deben silenciarse con un retry — el error debe propagar tal cual
  // para que la capa superior decida.
  it('does NOT retry on non-transient errors (e.g., SQL syntax)', async () => {
    queryImpl.mockImplementation(async () => {
      const err = new Error("Invalid column name 'foo'.") as Error & { code: string };
      err.code = 'EREQUEST';
      throw err;
    });
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    await expect(fabricQuery('SELECT foo FROM bar')).rejects.toThrow(/Invalid column/);
    expect(queryImpl).toHaveBeenCalledTimes(1);
  });

  // Caveat de message-matching: si el message dice "aborted" pero el caller
  // SÍ tiene un code legítimo no-transient (ej. SQL syntax error con la
  // palabra "aborted" en el mensaje), prefiero retry sobre miss porque el
  // costo de un retry extra es chico vs el costo de tirar un error
  // transitorio al usuario. Comportamiento documentado.
  it('treats /aborted/ in message as transient even with arbitrary code', async () => {
    let attempt = 0;
    queryImpl.mockImplementation(async () => {
      attempt++;
      if (attempt === 1) {
        const err = new Error('Stream aborted by peer') as Error & { code: string };
        err.code = 'ESTREAM';
        throw err;
      }
      return { recordset: [{ x: 400 }] };
    });
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    const rows = await fabricQuery<{ x: number }>('SELECT 1');
    expect(attempt).toBe(2);
    expect(rows[0]?.x).toBe(400);
  });

  // Si el segundo intento también falla transient (network real-down, SP
  // roto, RBAC quitado, secret rotado mal), no se reintenta de nuevo — el
  // error sale visible en lugar de loopear silenciosamente.
  it('stops after one retry: second ELOGIN propagates', async () => {
    queryImpl.mockImplementation(async () => {
      throw eloginError();
    });
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    await expect(fabricQuery('SELECT 1')).rejects.toMatchObject({ code: 'ELOGIN' });
    expect(queryImpl).toHaveBeenCalledTimes(2);
  });

  it('stops after one retry: second aborted propagates', async () => {
    queryImpl.mockImplementation(async () => {
      throw abortedError();
    });
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    await expect(fabricQuery('SELECT 1')).rejects.toThrow(/aborted/);
    expect(queryImpl).toHaveBeenCalledTimes(2);
  });
});
