import { describe, it, expect } from 'vitest';
import { endOfYesterdayUtc, utcDateOnly, firstOfMonth } from '@/lib/util/sql-dates';

describe('endOfYesterdayUtc', () => {
  it('returns yesterday at 00:00 UTC for a given "now"', () => {
    const now = new Date(Date.UTC(2026, 4, 22, 14, 37, 0)); // 2026-05-22 14:37 UTC
    const got = endOfYesterdayUtc(now);
    expect(got.toISOString()).toBe('2026-05-21T00:00:00.000Z');
  });

  it('crosses month boundary correctly (day 1 of month → last day of previous month)', () => {
    const now = new Date(Date.UTC(2026, 5, 1, 10, 0, 0)); // 2026-06-01 10:00 UTC
    const got = endOfYesterdayUtc(now);
    expect(got.toISOString()).toBe('2026-05-31T00:00:00.000Z');
  });

  it('crosses year boundary correctly (Jan 1 → Dec 31 prev year)', () => {
    const now = new Date(Date.UTC(2027, 0, 1, 5, 0, 0));
    const got = endOfYesterdayUtc(now);
    expect(got.toISOString()).toBe('2026-12-31T00:00:00.000Z');
  });

  it('handles leap-day correctly (Mar 1 of leap year → Feb 29)', () => {
    const now = new Date(Date.UTC(2028, 2, 1, 12, 0, 0)); // 2028 is leap
    const got = endOfYesterdayUtc(now);
    expect(got.toISOString()).toBe('2028-02-29T00:00:00.000Z');
  });

  it('strips time component (returns midnight UTC even if now is late evening)', () => {
    const now = new Date(Date.UTC(2026, 4, 22, 23, 59, 59));
    const got = endOfYesterdayUtc(now);
    expect(got.getUTCHours()).toBe(0);
    expect(got.getUTCMinutes()).toBe(0);
  });

  // Edge case documented in lib/filters/parse.ts: el día 1 del mes el
  // default range queda from=primer-día-del-mes, to=último-día-mes-anterior
  // → from > to. Aceptado: los servicios SQL devolverán 0 rows hasta las
  // ~06 UTC del día 2 (cuando llega la primera D-1 ingestion). NO se
  // compensa en el helper; es responsabilidad del caller decidir qué
  // hacer con ese rango.
  it('produces from > to on day 1 of the month when combined with firstOfMonth', () => {
    const day1 = new Date(Date.UTC(2026, 5, 1, 10, 0, 0));
    const from = firstOfMonth(day1);
    const to = endOfYesterdayUtc(day1);
    expect(from.getTime()).toBeGreaterThan(to.getTime());
    expect(from.toISOString().slice(0, 10)).toBe('2026-06-01');
    expect(to.toISOString().slice(0, 10)).toBe('2026-05-31');
  });

  it('defaults "now" to the actual current date when called without args', () => {
    const got = endOfYesterdayUtc();
    const expected = new Date(utcDateOnly(new Date()).getTime() - 86_400_000).toISOString();
    expect(got.toISOString()).toBe(expected);
  });
});
