import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const captured: { sql: string[] } = { sql: [] };
vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    captured.sql.push(q);
    return [{ v: 'X' }, { v: 'Y' }];
  }),
}));

beforeEach(() => {
  captured.sql = [];
});
afterEach(() => vi.resetModules());

describe('listDimensionValues', () => {
  it('queries daily_spend_fact for gold columns (snake_case)', async () => {
    const { listDimensionValues } = await import('../../src/server/services/explorer-dimensions');
    const values = await listDimensionValues('ServiceName', '');
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).toContain('SELECT DISTINCT TOP 200 service_name');
    expect(values).toEqual(['X', 'Y']);
  });

  it('queries silver_focus_cost for non-gold columns (PascalCase)', async () => {
    const { listDimensionValues } = await import('../../src/server/services/explorer-dimensions');
    await listDimensionValues('ResourceType', '');
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain('SELECT DISTINCT TOP 200 ResourceType');
  });

  it('applies LIKE filter when query string is non-empty', async () => {
    const { listDimensionValues } = await import('../../src/server/services/explorer-dimensions');
    await listDimensionValues('ServiceName', 'sto');
    expect(captured.sql[0]).toContain("LIKE '%sto%'");
  });

  it('rejects non-FOCUS columns', async () => {
    const { listDimensionValues } = await import('../../src/server/services/explorer-dimensions');
    await expect(listDimensionValues('InvoiceId', '')).rejects.toThrow(/FOCUS/);
  });
});
