import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlobalFilters } from '../../src/lib/filters/global';

const captured: { sql: string[] } = { sql: [] };

vi.mock('../../src/lib/data/source', () => ({
  isFakeMode: () => false,
}));

vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    captured.sql.push(q);
    return [];
  }),
}));

const baseFilters: GlobalFilters = {
  subs: [],
  from: new Date('2026-04-01T00:00:00Z'),
  to: new Date('2026-04-30T00:00:00Z'),
  cur: 'USD',
};

beforeEach(() => {
  captured.sql = [];
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-04-30T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('getTrendSeries daily query contract', () => {
  it('uses daily service_category instead of falling back to service_name', async () => {
    const { getTrendSeries } = await import('../../src/server/services/trends');

    await getTrendSeries(baseFilters, 'day', 'service_category');

    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).toContain('service_category AS category');
    expect(captured.sql[0]).not.toContain('service_name AS category');
  });

  it('uses silver_focus_cost for daily trend history older than the 35-day gold window', async () => {
    const { getTrendSeries } = await import('../../src/server/services/trends');

    await getTrendSeries(
      {
        ...baseFilters,
        from: new Date('2026-01-01T00:00:00Z'),
        subs: ['sub-a'],
      },
      'day',
      'service_category',
    );

    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).toContain('UNION ALL');
    expect(captured.sql[0]).toContain('ServiceCategory AS category');
    expect(captured.sql[0]).toContain('service_category AS category');
    expect(captured.sql[0]).toContain("ChargePeriodStart < '2026-03-26'");
    expect(captured.sql[0]).toContain("charge_period_start >= '2026-03-26'");
    expect(captured.sql[0]).toContain("SubAccountId IN ('sub-a')");
    expect(captured.sql[0]).toContain("sub_account_id IN ('sub-a')");
  });
});
