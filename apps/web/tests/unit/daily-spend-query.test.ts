import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const captured: { sql: string[] } = { sql: [] };

vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    captured.sql.push(q);
    return [];
  }),
}));

beforeEach(() => {
  captured.sql = [];
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-04-30T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('getDailySpend daily history source selection', () => {
  it('uses daily_spend_fact only when the requested range is inside the 35-day gold window', async () => {
    const { getDailySpend } = await import('../../src/lib/fabric/queries/spend');

    await getDailySpend({
      from: new Date('2026-04-01T00:00:00Z'),
      to: new Date('2026-04-30T00:00:00Z'),
      currency: 'USD',
    });

    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).not.toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain("charge_period_start >= '2026-04-01'");
  });

  it('splits ranges older than the gold window between silver_focus_cost and daily_spend_fact', async () => {
    const { getDailySpend } = await import('../../src/lib/fabric/queries/spend');

    await getDailySpend({
      from: new Date('2026-01-01T00:00:00Z'),
      to: new Date('2026-04-30T00:00:00Z'),
      currency: 'USD',
      subAccountIds: ['sub-a'],
      serviceNames: ['Virtual Machines'],
    });

    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).toContain('UNION ALL');
    expect(captured.sql[0]).toContain("ChargePeriodStart < '2026-03-26'");
    expect(captured.sql[0]).toContain("charge_period_start >= '2026-03-26'");
    expect(captured.sql[0]).toContain("BillingCurrency = 'USD'");
    expect(captured.sql[0]).toContain("billing_currency = 'USD'");
    expect(captured.sql[0]).toContain("SubAccountId IN ('sub-a')");
    expect(captured.sql[0]).toContain("sub_account_id IN ('sub-a')");
    expect(captured.sql[0]).toContain("ServiceName IN ('Virtual Machines')");
    expect(captured.sql[0]).toContain("service_name IN ('Virtual Machines')");
  });
});
