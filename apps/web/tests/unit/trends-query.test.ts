import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlobalFilters } from '../../src/lib/filters/global';
import type { StackBy } from '../../src/server/services/trends';

const captured: { sql: string[]; nextRows: unknown[] | null } = { sql: [], nextRows: null };

vi.mock('../../src/lib/data/source', () => ({
  isFakeMode: () => false,
}));

vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    captured.sql.push(q);
    if (captured.nextRows) {
      const out = captured.nextRows;
      captured.nextRows = null;
      return out;
    }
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
  captured.nextRows = null;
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

  // Regression: el chart renderiza una serie por nombre en `categories`. Si
  // `categories` se truncaba a 8 sin agrupar el resto en "Otras categorías", los
  // stacks con muchas categorías (Service Name 50+) perdían el costo de la cola
  // y el total diario visible variaba según `stackBy`. Para los 5 stacks con la
  // misma data, la suma de las series renderizadas debe coincidir.
  it.each([
    'service_category',
    'service_name',
    'sub_account_name',
    'region',
    'charge_category',
  ] as StackBy[])(
    'preserves total daily cost across the 8-category cap when stackBy=%s',
    async (stackBy) => {
      const day = '2026-04-15';
      captured.nextRows = Array.from({ length: 15 }, (_, i) => ({
        period: day,
        category: `cat-${i + 1}`,
        total: 10,
      }));
      const { getTrendSeries } = await import('../../src/server/services/trends');
      const { rows, categories } = await getTrendSeries(baseFilters, 'day', stackBy);

      expect(rows).toHaveLength(1);
      expect(categories).toContain('Otras categorías');
      expect(categories).toHaveLength(9);
      const dayRow = rows[0]!;
      const sum = categories.reduce((s, c) => s + Number(dayRow[c] ?? 0), 0);
      expect(sum).toBe(150);
    },
  );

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
