// apps/web/tests/unit/period-buckets.test.ts
import { describe, expect, it } from 'vitest';
import { bucketsForRange, periodLabel } from '@/lib/tag-quality/period-buckets';

const TODAY = new Date('2026-06-02T12:00:00Z');

describe('bucketsForRange', () => {
  it('month / 6m → 6 períodos terminando en junio 2026', () => {
    const result = bucketsForRange({ granularity: 'month', range: '6m', today: TODAY });
    expect(result.periods.length).toBe(6);
    expect(result.periods[0]!.toISOString().slice(0, 7)).toBe('2026-01');
    expect(result.periods[5]!.toISOString().slice(0, 7)).toBe('2026-06');
    expect(result.clamped).toBe(false);
  });

  it('day / 1m → últimos ~30 días, sin clamp porque <=35', () => {
    const result = bucketsForRange({ granularity: 'day', range: '1m', today: TODAY });
    expect(result.periods.length).toBeGreaterThanOrEqual(28);
    expect(result.periods.length).toBeLessThanOrEqual(31);
    expect(result.clamped).toBe(false);
  });

  it('day / all → auto-clamp a 35 días', () => {
    const result = bucketsForRange({ granularity: 'day', range: 'all', today: TODAY });
    expect(result.periods.length).toBe(35);
    expect(result.clamped).toBe(true);
    expect(result.effectiveRange).toBe('1m');
  });

  it('week / 12m → auto-clamp porque excede 35d', () => {
    const result = bucketsForRange({ granularity: 'week', range: '12m', today: TODAY });
    expect(result.clamped).toBe(true);
    expect(result.periods.length).toBeLessThanOrEqual(6);
  });

  it('week empieza en lunes', () => {
    const result = bucketsForRange({ granularity: 'week', range: '1m', today: TODAY });
    for (const p of result.periods) {
      expect(p.getUTCDay()).toBe(1); // lunes
    }
  });

  it('week: start/end coinciden con primer/último período (lunes)', () => {
    const result = bucketsForRange({ granularity: 'week', range: '12m', today: TODAY });
    expect(result.periods.length).toBeGreaterThan(0);
    // end debe ser el último lunes en periods (no `todayStart`).
    expect(result.end.getUTCDay()).toBe(1);
    expect(result.end.toISOString()).toBe(result.periods[result.periods.length - 1]!.toISOString());
    // start debe ser el primer lunes en periods (no `firstMonday` previo al rango).
    expect(result.start.toISOString()).toBe(result.periods[0]!.toISOString());
  });

  it('year / all → desde 2024', () => {
    const result = bucketsForRange({ granularity: 'year', range: 'all', today: TODAY });
    expect(result.periods.length).toBeGreaterThanOrEqual(3);
    expect(result.periods[0]!.getUTCFullYear()).toBe(2024);
  });
});

describe('periodLabel', () => {
  it('formats month with spanish month name', () => {
    expect(periodLabel(new Date('2026-05-01T00:00:00Z'), 'month')).toBe('may 2026');
  });

  it('formats week with ISO week number', () => {
    expect(periodLabel(new Date('2026-05-04T00:00:00Z'), 'week')).toMatch(/^sem \d{1,2} 2026$/);
  });

  it('week label matches ISO 8601 week number (known reference)', () => {
    // 2026-01-01 is a Thursday → ISO week 1 of 2026.
    expect(periodLabel(new Date('2026-01-01T00:00:00Z'), 'week')).toBe('sem 1 2026');
    // 2026-05-04 is a Monday → ISO week 19.
    expect(periodLabel(new Date('2026-05-04T00:00:00Z'), 'week')).toBe('sem 19 2026');
  });

  it('formats day as ISO', () => {
    expect(periodLabel(new Date('2026-05-12T00:00:00Z'), 'day')).toBe('2026-05-12');
  });

  it('formats year as 4-digit', () => {
    expect(periodLabel(new Date('2026-01-01T00:00:00Z'), 'year')).toBe('2026');
  });
});
