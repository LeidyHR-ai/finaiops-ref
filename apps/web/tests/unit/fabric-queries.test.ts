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
    // No date filter → default monthly path (pre-aggregated table).
    expect(captured.sql[0]).toMatch(/FROM monthly_spend_fact/);
  });

  it('getMonthlySpendByService uses daily_spend_fact when a date range is set', async () => {
    const { getMonthlySpendByService } = await import('../../src/lib/fabric/queries/spend');
    await getMonthlySpendByService({
      topN: 5,
      currency: 'USD',
      from: new Date('2026-05-04'),
      to: new Date('2026-05-11'),
    });
    expect(captured.sql[0]).toMatch(/FROM daily_spend_fact/);
    expect(captured.sql[0]).toMatch(/charge_period_start >= '2026-05-04'/);
    expect(captured.sql[0]).toMatch(/charge_period_start <= '2026-05-11'/);
  });

  it('getMoMComparison switches to daily and shifts by window length when a date range is set', async () => {
    const { getMoMComparison } = await import('../../src/lib/fabric/queries/spend');
    await getMoMComparison({
      currency: 'USD',
      from: new Date('2026-05-04'),
      to: new Date('2026-05-11'),
    });
    const sql = captured.sql[captured.sql.length - 1];
    expect(sql).toMatch(/FROM daily_spend_fact/);
    expect(sql).toMatch(/charge_period_start >= '2026-05-04'/);
    expect(sql).toMatch(/charge_period_start <= '2026-05-11'/);
    // Previous window = same length, immediately preceding (Apr 26 → May 3).
    expect(sql).toMatch(/charge_period_start >= '2026-04-26'/);
    expect(sql).toMatch(/charge_period_start <= '2026-05-03'/);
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
  it('getMonthlySpendByTag filters on tag_key (+ _untagged_ bucket) and floors date range to month', async () => {
    const { getMonthlySpendByTag } = await import('../../src/lib/fabric/queries/tags');
    await getMonthlySpendByTag({
      tagKey: 'Application',
      from: new Date('2026-04-01'),
      to: new Date('2026-04-30'),
    });
    // El filtro debe incluir tanto el tag_key solicitado como el bucket sentinel
    // '_untagged_' para que el consumidor pueda computar coverage (tagged vs untagged).
    // La estructura real del bucket en silver es { tag_key: '_untagged_', tag_value: '' }.
    expect(captured.sql[0]).toMatch(/tag_key IN \('Application', '_untagged_'\)/);
    // Both `from` and `to` floor to first-of-month so day-precision filters
    // (e.g. "Last 7 days") still resolve to the month they fall inside.
    expect(captured.sql[0]).toMatch(/billing_month >= '2026-04-01'/);
    expect(captured.sql[0]).toMatch(/billing_month <= '2026-04-01'/);
  });

  it('getMonthlySpendByTag floors a sub-month range to its month', async () => {
    const { getMonthlySpendByTag } = await import('../../src/lib/fabric/queries/tags');
    await getMonthlySpendByTag({
      tagKey: 'App',
      from: new Date('2026-05-04'),
      to: new Date('2026-05-11'),
    });
    expect(captured.sql[0]).toMatch(/billing_month >= '2026-05-01'/);
    expect(captured.sql[0]).toMatch(/billing_month <= '2026-05-01'/);
  });

  it('getCoverageByService computes coverage_pct per service_category (silver + JSON_VALUE)', async () => {
    const { getCoverageByService } = await import('../../src/lib/fabric/queries/tags');
    await getCoverageByService('Application_Service', {
      from: new Date('2026-04-01'),
      currency: 'USD',
    });
    // Post-fix Codex round 2: la query ahora va a silver_focus_cost con
    // JSON_VALUE(Tags_json, '$.<tagKey>') para cobertura REAL por categoría
    // (antes aplicaba el % global a cada categoría → todas heredaban el mismo).
    expect(captured.sql[0]).toMatch(/FROM silver_focus_cost/);
    expect(captured.sql[0]).toMatch(/JSON_VALUE\(Tags_json, '\$\.Application_Service'\)/);
    expect(captured.sql[0]).toMatch(/GROUP BY ServiceCategory/);
    expect(captured.sql[0]).toMatch(/coverage_pct/);
    expect(captured.sql[0]).toMatch(/BillingCurrency = 'USD'/);
  });

  it('getCoverageByService rechaza tagKey con caracteres no soportados (SQL injection guard)', async () => {
    const { getCoverageByService } = await import('../../src/lib/fabric/queries/tags');
    await expect(getCoverageByService("foo'); DROP TABLE x;--", {})).rejects.toThrow(
      /caracteres no soportados/,
    );
  });
});
