import { describe, it, expect } from 'vitest';
import {
  appendGlobalFilters,
  currentMonthRange,
  parseGlobalFiltersFromSearchParams,
} from '@/lib/filters/parse';
import type { GlobalFilters } from '@/lib/filters/global';

describe('parseGlobalFiltersFromSearchParams', () => {
  it('materializes current_month defaults when no from/to params (con fallback día-1)', () => {
    const f = parseGlobalFiltersFromSearchParams({});
    expect(f.subs).toEqual([]);
    expect(f.cur).toBe('USD');
    // Comparamos contra el mismo helper currentMonthRange() — así el test
    // permanece correcto en cualquier día del mes, incluyendo el día 1 cuando
    // el fallback retorna el mes anterior completo.
    const range = currentMonthRange();
    expect(f.from?.toISOString().slice(0, 10)).toBe(range.from.toISOString().slice(0, 10));
    expect(f.to?.toISOString().slice(0, 10)).toBe(range.to.toISOString().slice(0, 10));
  });

  // Edge case del día 1 (en hora tenant): from > to en el cálculo natural →
  // fallback al mes anterior pero recortado hasta D-2 (anteayer) para evitar
  // mostrar el último día del mes anterior si está parcial upstream.
  it('día 1 del mes: fallback hasta D-2 (excluye último día parcial)', () => {
    // 2026-06-01 05:00 UTC = 2026-06-01 00:00 Bogota — primer instante del
    // día 1 en zona del tenant.
    const day1 = new Date('2026-06-01T05:00:00Z');
    const range = currentMonthRange(day1);
    expect(range.from.toISOString().slice(0, 10)).toBe('2026-05-01');
    // D-2 desde 1-jun Bogota = 30-may (excluye 31-may parcial).
    expect(range.to.toISOString().slice(0, 10)).toBe('2026-05-30');
  });

  it('día 15 del mes: rango natural sin fallback', () => {
    const day15 = new Date('2026-06-15T15:00:00Z');
    const range = currentMonthRange(day15);
    expect(range.from.toISOString().slice(0, 10)).toBe('2026-06-01');
    expect(range.to.toISOString().slice(0, 10)).toBe('2026-06-14');
  });

  it('día 2 del mes: from = primer día actual, to = día 1 (sin fallback)', () => {
    // 2026-06-02 06:00 UTC = 2026-06-02 01:00 Bogota — primera hora del día 2
    // en tenant tz (justo después del cutoff del día 1).
    const day2 = new Date('2026-06-02T06:00:00Z');
    const range = currentMonthRange(day2);
    expect(range.from.toISOString().slice(0, 10)).toBe('2026-06-01');
    expect(range.to.toISOString().slice(0, 10)).toBe('2026-06-01');
  });

  it('parses subs as comma-separated array, dropping empties', () => {
    const f = parseGlobalFiltersFromSearchParams({ subs: 'a,b,,c' });
    expect(f.subs).toEqual(['a', 'b', 'c']);
  });

  it('parses valid ISO dates', () => {
    const f = parseGlobalFiltersFromSearchParams({
      from: '2026-04-01',
      to: '2026-04-28',
    });
    expect(f.from?.toISOString().slice(0, 10)).toBe('2026-04-01');
    expect(f.to?.toISOString().slice(0, 10)).toBe('2026-04-28');
  });

  it('falls back to current_month defaults when from/to are unparseable', () => {
    const f = parseGlobalFiltersFromSearchParams({
      from: 'garbage',
      to: 'not-a-date',
    });
    // Mismo invariante que el caso "no params": el resultado debe coincidir
    // con currentMonthRange() — date-agnóstico (sirve día 1, 15, etc.).
    const range = currentMonthRange();
    expect(f.from?.toISOString().slice(0, 10)).toBe(range.from.toISOString().slice(0, 10));
    expect(f.to?.toISOString().slice(0, 10)).toBe(range.to.toISOString().slice(0, 10));
  });

  it('keeps unilateral from (or to) and does not materialize the other side', () => {
    // Si SOLO uno está set, NO defaulteamos el otro — esto preserva la
    // intención del usuario de "todo desde X" o "todo hasta Y".
    const f = parseGlobalFiltersFromSearchParams({ from: '2026-01-01' });
    expect(f.from?.toISOString().slice(0, 10)).toBe('2026-01-01');
    expect(f.to).toBeNull();
  });

  it('falls back to USD when cur is unknown', () => {
    const f = parseGlobalFiltersFromSearchParams({ cur: 'XYZ' });
    expect(f.cur).toBe('USD');
  });

  it('falls back to USD when cur is empty string', () => {
    const f = parseGlobalFiltersFromSearchParams({ cur: '' });
    expect(f.cur).toBe('USD');
  });

  it('accepts each supported currency', () => {
    for (const c of ['USD', 'COP', 'MXN', 'EUR']) {
      expect(parseGlobalFiltersFromSearchParams({ cur: c }).cur).toBe(c);
    }
  });

  it('takes first value when param is repeated as array', () => {
    const f = parseGlobalFiltersFromSearchParams({ cur: ['MXN', 'EUR'] });
    expect(f.cur).toBe('MXN');
  });
});

describe('appendGlobalFilters', () => {
  const empty: GlobalFilters = { subs: [], from: null, to: null, cur: 'USD' };

  it('returns path unchanged when filters are at defaults', () => {
    expect(appendGlobalFilters('/trends', empty)).toBe('/trends');
  });

  it('appends subs as comma-joined value', () => {
    const f: GlobalFilters = { ...empty, subs: ['a', 'b'] };
    const sp = new URL('http://x' + appendGlobalFilters('/trends', f)).searchParams;
    expect(sp.get('subs')).toBe('a,b');
  });

  it('appends from/to as ISO date (YYYY-MM-DD)', () => {
    const f: GlobalFilters = {
      ...empty,
      from: new Date('2026-04-01'),
      to: new Date('2026-04-28'),
    };
    const sp = new URL('http://x' + appendGlobalFilters('/trends', f)).searchParams;
    expect(sp.get('from')).toBe('2026-04-01');
    expect(sp.get('to')).toBe('2026-04-28');
  });

  it('omits cur when default, includes when non-default', () => {
    expect(appendGlobalFilters('/trends', { ...empty, cur: 'USD' })).toBe('/trends');
    expect(appendGlobalFilters('/trends', { ...empty, cur: 'MXN' })).toBe('/trends?cur=MXN');
  });

  it('round-trips through parse', () => {
    const original: GlobalFilters = {
      subs: ['/subscriptions/x', '/subscriptions/y'],
      from: new Date('2026-04-01'),
      to: new Date('2026-04-28'),
      cur: 'EUR',
    };
    const url = new URL('http://x' + appendGlobalFilters('/trends', original));
    const parsed = parseGlobalFiltersFromSearchParams(
      Object.fromEntries(url.searchParams.entries()),
    );
    expect(parsed.subs).toEqual(original.subs);
    expect(parsed.from?.toISOString().slice(0, 10)).toBe('2026-04-01');
    expect(parsed.to?.toISOString().slice(0, 10)).toBe('2026-04-28');
    expect(parsed.cur).toBe('EUR');
  });
});
