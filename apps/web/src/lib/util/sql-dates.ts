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
 * Default tenant timezone. Single-tenant TI724 today; multi-tenant (Fase 1)
 * tendrá que resolver esto por tenant. Hardcoded acá para que la migración
 * sea un solo punto de cambio: agregar un argumento `timeZone` a los
 * call-sites cuando llegue multi-tenant.
 */
const DEFAULT_TENANT_TIMEZONE = 'America/Bogota';

/**
 * Returns "yesterday at 00:00 UTC" interpreted from the tenant's local
 * timezone. This is the default upper bound (`to`) of all date filters
 * and presets.
 *
 * Why: Azure Cost Management produces D-0 data progressively during the
 * first 12h post-close, so including today in a chart drew a misleading
 * drop to near-zero on the last bar. Cutting at D-1 fixes that. But D-1
 * has to be relative to the user's day, not UTC's day — otherwise a
 * Colombian user opening at 20:00 local (= 01:00 UTC next day) gets
 * "yesterday UTC" which is still TODAY for them.
 *
 * The returned Date is at UTC 00:00 of the calendar day "yesterday in
 * tenant tz". Example: at 2026-05-22T20:21:00-05:00 (= 2026-05-23T01:21Z)
 * for America/Bogota, returns 2026-05-21T00:00Z. The downstream SQL
 * (`WHERE charge_period_start <= '2026-05-21'`) reflects what the user
 * considers "yesterday".
 */
export function endOfYesterdayInTenantTz(
  now = new Date(),
  timeZone: string = DEFAULT_TENANT_TIMEZONE,
): Date {
  // Use Intl to read the calendar day in the tenant tz, then subtract 1.
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = fmt.formatToParts(now);
  const yyyy = Number(parts.find((p) => p.type === 'year')!.value);
  const mm = Number(parts.find((p) => p.type === 'month')!.value);
  const dd = Number(parts.find((p) => p.type === 'day')!.value);
  // Construct yesterday-in-tenant-tz at UTC midnight. The resulting Date
  // is what SQL needs: a calendar date with no time-of-day ambiguity.
  return new Date(Date.UTC(yyyy, mm - 1, dd - 1));
}

/**
 * @deprecated since 2026-05-22 — use `endOfYesterdayInTenantTz` instead.
 * Kept as alias for transition; will be removed once all call-sites and
 * tests have migrated. Returns UTC-yesterday (wrong for Colombian users
 * after 19:00 local).
 */
export function endOfYesterdayUtc(now = new Date()): Date {
  return endOfYesterdayInTenantTz(now);
}
