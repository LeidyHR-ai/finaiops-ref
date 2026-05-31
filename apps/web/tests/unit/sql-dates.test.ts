import { describe, it, expect } from 'vitest';
import {
  endOfYesterdayInTenantTz,
  endOfYesterdayUtc,
  firstOfMonth,
  firstOfNextMonthInTenantTz,
} from '@/lib/util/sql-dates';

describe('endOfYesterdayInTenantTz', () => {
  // Caso baseline: mediodía UTC en zona Bogota (UTC-5). La fecha calendario
  // coincide entre UTC y Bogota a esa hora, así que "ayer" es el mismo día
  // en ambas.
  it('returns yesterday at 00:00 UTC for a midday "now"', () => {
    const now = new Date(Date.UTC(2026, 4, 22, 14, 37, 0));
    const got = endOfYesterdayInTenantTz(now);
    expect(got.toISOString()).toBe('2026-05-21T00:00:00.000Z');
  });

  // El bug que motivó el cambio: 20:21 hora Bogota del 22-may = 01:21 UTC
  // del 23-may. Con el helper viejo (UTC) "ayer" era 22-may, pero para el
  // usuario en Bogota ayer es 21-may.
  it('returns "yesterday in Bogota" even when UTC already crossed to next day', () => {
    // 2026-05-22T20:21:00-05:00 = 2026-05-23T01:21:00Z
    const now = new Date('2026-05-23T01:21:00Z');
    const got = endOfYesterdayInTenantTz(now);
    expect(got.toISOString()).toBe('2026-05-21T00:00:00.000Z');
  });

  // Simétrico: en una zona AHEAD of UTC (e.g. Sydney UTC+10), abrir
  // temprano por la mañana puede colocar al usuario en un día calendario
  // que UTC todavía no alcanzó.
  it('respects positive-offset tz: yesterday in Sydney when UTC still on day before', () => {
    // 2026-05-23T08:00:00+10:00 = 2026-05-22T22:00:00Z. Sydney está en
    // 23-may pero UTC todavía 22-may; "ayer Sydney" = 22-may.
    const now = new Date('2026-05-22T22:00:00Z');
    const got = endOfYesterdayInTenantTz(now, 'Australia/Sydney');
    expect(got.toISOString()).toBe('2026-05-22T00:00:00.000Z');
  });

  it('crosses month boundary correctly in tenant tz', () => {
    // 2026-06-01T10:00Z = 2026-06-01T05:00 Bogota. Ayer Bogota = 31-may.
    const now = new Date(Date.UTC(2026, 5, 1, 10, 0, 0));
    const got = endOfYesterdayInTenantTz(now);
    expect(got.toISOString()).toBe('2026-05-31T00:00:00.000Z');
  });

  it('crosses year boundary correctly in tenant tz', () => {
    // 2027-01-01T05:00Z = 2027-01-01T00:00 Bogota. Ayer Bogota = 31-dic-26.
    const now = new Date(Date.UTC(2027, 0, 1, 5, 0, 0));
    const got = endOfYesterdayInTenantTz(now);
    expect(got.toISOString()).toBe('2026-12-31T00:00:00.000Z');
  });

  it('handles leap-day correctly in tenant tz', () => {
    // 2028-03-01T12:00Z = 2028-03-01T07:00 Bogota. Ayer Bogota = 29-feb.
    const now = new Date(Date.UTC(2028, 2, 1, 12, 0, 0));
    const got = endOfYesterdayInTenantTz(now);
    expect(got.toISOString()).toBe('2028-02-29T00:00:00.000Z');
  });

  it('returns midnight UTC (strips time component)', () => {
    const now = new Date('2026-05-22T18:59:59Z'); // 13:59 Bogota
    const got = endOfYesterdayInTenantTz(now);
    expect(got.getUTCHours()).toBe(0);
    expect(got.getUTCMinutes()).toBe(0);
    expect(got.getUTCSeconds()).toBe(0);
  });

  it('default timeZone is America/Bogota (TI724 tenant)', () => {
    // 23-may 03:00 UTC = 22-may 22:00 Bogota. Con default tz: ayer = 21-may.
    const now = new Date('2026-05-23T03:00:00Z');
    expect(endOfYesterdayInTenantTz(now).toISOString()).toBe('2026-05-21T00:00:00.000Z');
    // Explicit Bogota: idéntico.
    expect(endOfYesterdayInTenantTz(now, 'America/Bogota').toISOString()).toBe(
      '2026-05-21T00:00:00.000Z',
    );
    // Explicit UTC: ayer = 22-may (porque UTC ya está en 23-may).
    expect(endOfYesterdayInTenantTz(now, 'UTC').toISOString()).toBe('2026-05-22T00:00:00.000Z');
  });
});

describe('endOfYesterdayUtc (deprecated alias)', () => {
  it('delegates to endOfYesterdayInTenantTz with default tz', () => {
    const now = new Date('2026-05-23T01:21:00Z'); // 22-may 20:21 Bogota
    const viaAlias = endOfYesterdayUtc(now);
    const viaTenant = endOfYesterdayInTenantTz(now);
    expect(viaAlias.toISOString()).toBe(viaTenant.toISOString());
    // Y ambos dan 21-may (no 22-may como sería con UTC puro).
    expect(viaAlias.toISOString()).toBe('2026-05-21T00:00:00.000Z');
  });
});

describe('firstOfNextMonthInTenantTz', () => {
  it('returns first of next month for mid-month date in Bogota', () => {
    // 2026-05-15 at noon UTC = still 2026-05-15 in Bogota (UTC-5)
    const now = new Date(Date.UTC(2026, 4, 15, 17, 0, 0));
    const got = firstOfNextMonthInTenantTz(now);
    expect(got.toISOString()).toBe('2026-06-01T00:00:00.000Z');
  });

  it('crosses year boundary: December -> January', () => {
    const now = new Date(Date.UTC(2026, 11, 20, 17, 0, 0)); // Dec 20 UTC = Dec 20 Bogota
    const got = firstOfNextMonthInTenantTz(now);
    expect(got.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('is always exactly one day after lastDayOfMonth', () => {
    // May in Bogota: last day = 2026-05-31, next month first = 2026-06-01
    const now = new Date(Date.UTC(2026, 4, 10, 17, 0, 0));
    const got = firstOfNextMonthInTenantTz(now);
    expect(got.getUTCDate()).toBe(1);
    expect(got.getUTCMonth()).toBe(5); // June = 5 (0-indexed)
    expect(got.getUTCFullYear()).toBe(2026);
  });
});

describe('endOfYesterday + firstOfMonth (default range edge case)', () => {
  // Edge documentado: el día 1 del mes en tenant tz, el rango por default
  // queda from > to (current month aún sin D-1 disponible). Aceptado.
  it('produces from > to on day 1 of the month (tenant tz)', () => {
    const day1 = new Date('2026-06-01T10:00:00Z'); // 05:00 Bogota
    const from = firstOfMonth(day1);
    const to = endOfYesterdayInTenantTz(day1);
    expect(from.getTime()).toBeGreaterThan(to.getTime());
    expect(from.toISOString().slice(0, 10)).toBe('2026-06-01');
    expect(to.toISOString().slice(0, 10)).toBe('2026-05-31');
  });
});
