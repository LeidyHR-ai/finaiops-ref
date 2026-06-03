// apps/web/src/lib/tag-quality/period-buckets.ts
export type Granularity = 'day' | 'week' | 'month' | 'year';
export type Range = '1m' | '3m' | '6m' | '12m' | 'all';

export interface BucketsResult {
  start: Date; // inclusive, UTC al 00:00 del primer período (== periods[0])
  end: Date; // inclusive, UTC al 00:00 del último período (== periods[periods.length-1])
  periods: Date[];
  clamped: boolean;
  effectiveRange: Range;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_DAILY_DAYS = 35;
const ALL_START_YEAR = 2024;

function monthsBack(today: Date, n: number): Date {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - n + 1, 1));
  return d;
}

function startOfMonthUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function startOfDayUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function startOfWeekMondayUTC(d: Date): Date {
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = (day + 6) % 7; // days since Monday
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - diff);
  return startOfDayUTC(monday);
}

function startOfYearUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
}

function rangeMonths(range: Range): number | 'all' {
  switch (range) {
    case '1m':
      return 1;
    case '3m':
      return 3;
    case '6m':
      return 6;
    case '12m':
      return 12;
    case 'all':
      return 'all';
  }
}

export function bucketsForRange(args: {
  granularity: Granularity;
  range: Range;
  today: Date;
}): BucketsResult {
  const { granularity, range, today } = args;

  let effectiveRange: Range = range;
  let clamped = false;
  if (granularity === 'day' || granularity === 'week') {
    const months = rangeMonths(range);
    if (months === 'all' || (typeof months === 'number' && months > 1)) {
      effectiveRange = '1m';
      clamped = months !== 1;
    }
  }

  if (granularity === 'month') {
    const months = rangeMonths(effectiveRange);
    const start =
      months === 'all' ? new Date(Date.UTC(ALL_START_YEAR, 0, 1)) : monthsBack(today, months);
    const end = startOfMonthUTC(today);
    const periods: Date[] = [];
    const cursor = new Date(start);
    while (cursor <= end) {
      periods.push(new Date(cursor));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return { start, end, periods, clamped, effectiveRange };
  }

  if (granularity === 'year') {
    const startYear =
      effectiveRange === 'all'
        ? ALL_START_YEAR
        : today.getUTCFullYear() - (rangeMonths(effectiveRange) === 12 ? 1 : 0);
    const start = new Date(Date.UTC(startYear, 0, 1));
    const end = startOfYearUTC(today);
    const periods: Date[] = [];
    for (let y = startYear; y <= today.getUTCFullYear(); y++) {
      periods.push(new Date(Date.UTC(y, 0, 1)));
    }
    return { start, end, periods, clamped, effectiveRange };
  }

  const todayStart = startOfDayUTC(today);
  // Si hubo clamp: ventana fija de 35 días. Si rango natural '1m': un mes calendario atrás (~28-31 días).
  const start = clamped
    ? new Date(todayStart.getTime() - (MAX_DAILY_DAYS - 1) * MS_PER_DAY)
    : startOfDayUTC(
        new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, today.getUTCDate() + 1)),
      );
  const end = todayStart;
  const lookbackDays = Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;

  if (granularity === 'day') {
    const periods: Date[] = [];
    for (let i = 0; i < lookbackDays; i++) {
      periods.push(new Date(start.getTime() + i * MS_PER_DAY));
    }
    return { start, end, periods, clamped, effectiveRange };
  }

  const firstMonday = startOfWeekMondayUTC(start);
  const periods: Date[] = [];
  const cursor = new Date(firstMonday);
  while (cursor <= end) {
    if (cursor >= start) periods.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  // Normalizar: start/end == primer/último período (lunes).
  const weekStart = periods.length > 0 ? new Date(periods[0]!) : firstMonday;
  const weekEnd = periods.length > 0 ? new Date(periods[periods.length - 1]!) : end;
  return { start: weekStart, end: weekEnd, periods, clamped, effectiveRange };
}

const MONTH_NAMES_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function isoWeekNumber(d: Date): number {
  // ISO 8601: week 1 is the week containing the first Thursday of the year.
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  // Move to Thursday of the current ISO week (Mon=1..Sun=7, Thu=4).
  target.setUTCDate(target.getUTCDate() + 4 - (target.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function periodLabel(d: Date, g: Granularity): string {
  switch (g) {
    case 'month':
      return `${MONTH_NAMES_ES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    case 'week':
      return `sem ${isoWeekNumber(d)} ${d.getUTCFullYear()}`;
    case 'day':
      return d.toISOString().slice(0, 10);
    case 'year':
      return String(d.getUTCFullYear());
  }
}
