import { describe, it, expect, vi, beforeEach } from 'vitest';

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
      return {
        query: vi.fn(async () => ({ recordset: [{ x: 42 }] })),
      };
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

describe('fabric pool', () => {
  beforeEach(() => vi.resetModules());

  it('returns rows from a query', async () => {
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    const rows = await fabricQuery<{ x: number }>('SELECT 1 AS x');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.x).toBe(42);
  });
});
