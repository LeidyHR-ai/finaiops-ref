import { describe, it, expect, vi, beforeEach } from 'vitest';

const captured: { sql: string[] } = { sql: [] };

vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    captured.sql.push(q);
    if (q.includes('UNION ALL')) {
      return [
        { period: 'current', total: 1500 },
        { period: 'previous', total: 1000 },
      ];
    }
    if (q.includes('TOP 10')) return [{ service_name: 'Storage', total: 800 }];
    return [];
  }),
}));

beforeEach(() => {
  captured.sql = [];
});

describe('spend queries', () => {
  it('getMoMComparison computes 50% delta', async () => {
    const { getMoMComparison } = await import('../../src/lib/fabric/queries/spend');
    const r = await getMoMComparison({ currency: 'USD' });
    expect(r.current).toBe(1500);
    expect(r.previous).toBe(1000);
    expect(r.deltaPct).toBe(50);
  });

  it('getMonthlySpendByService injects TOP N and currency filter', async () => {
    const { getMonthlySpendByService } = await import('../../src/lib/fabric/queries/spend');
    await getMonthlySpendByService({ topN: 10, currency: 'USD', subAccountIds: ['sub-a'] });
    expect(captured.sql[0]).toMatch(/TOP 10/);
    expect(captured.sql[0]).toMatch(/billing_currency = 'USD'/);
    expect(captured.sql[0]).toMatch(/sub_account_id IN \('sub-a'\)/);
  });
});

describe('anomaly severity', () => {
  it('classifies z-scores correctly', async () => {
    const { severityFromZ } = await import('../../src/lib/fabric/queries/anomalies');
    expect(severityFromZ(2)).toBe('low');
    expect(severityFromZ(3)).toBe('medium');
    expect(severityFromZ(-3.5)).toBe('medium');
    expect(severityFromZ(4.2)).toBe('high');
  });
});

describe('tags queries', () => {
  it('getMonthlySpendByTag filters on tag_key and date range', async () => {
    const { getMonthlySpendByTag } = await import('../../src/lib/fabric/queries/tags');
    await getMonthlySpendByTag({
      tagKey: 'Application',
      from: new Date('2026-04-01'),
      to: new Date('2026-04-30'),
    });
    expect(captured.sql[0]).toMatch(/tag_key = 'Application'/);
    expect(captured.sql[0]).toMatch(/'2026-04-01'/);
    expect(captured.sql[0]).toMatch(/'2026-04-30'/);
  });

  it('getCoverageByService computes coverage_pct expression', async () => {
    const { getCoverageByService } = await import('../../src/lib/fabric/queries/tags');
    await getCoverageByService('Application', { from: new Date('2026-04-01'), currency: 'USD' });
    expect(captured.sql[0]).toMatch(/coverage_pct/);
    expect(captured.sql[0]).toMatch(/_untagged_/);
    expect(captured.sql[0]).toMatch(/billing_currency = 'USD'/);
  });
});
