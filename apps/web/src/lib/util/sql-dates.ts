/** Format a Date as 'YYYY-MM-DD' for SQL date literals. */
export function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Format a Date as 'YYYY-MM-DD' for URL query params and display. Same wire shape as dateLit, kept as a distinct symbol for non-SQL callers. */
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** First-of-month UTC date for the given date (defaults to today). */
export function firstOfMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

/** Add N months to a UTC date, clamping the day to the new month's last day. */
export function addMonths(d: Date, months: number): Date {
  const monthStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(
    Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      monthStart.getUTCFullYear(),
      monthStart.getUTCMonth(),
      Math.min(d.getUTCDate(), lastDay),
    ),
  );
}

/** UTC date-only (time stripped) for the given date. */
export function utcDateOnly(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Yesterday at 00:00 UTC. Used as the default upper bound (`to`) of all
 * date filters and presets, replacing "today". Azure Cost Management
 * produces D-0 data progressively during the first 12h post-cierre, so
 * including today in a chart always showed a misleading visual drop to
 * near-zero on the last bar. Cutting at D-1 reflects data that the
 * pipeline has had a full ingestion cycle to consolidate.
 */
export function endOfYesterdayUtc(now = new Date()): Date {
  return new Date(utcDateOnly(now).getTime() - 86_400_000);
}
