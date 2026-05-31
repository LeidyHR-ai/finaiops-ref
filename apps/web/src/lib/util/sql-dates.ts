/**
 * Default tenant timezone. Single-tenant TI724 today; multi-tenant (Fase 1)
 * tendrá que resolver esto por tenant. Hardcoded acá para que la migración
 * sea un solo punto de cambio: agregar un argumento `timeZone` a los
 * call-sites cuando llegue multi-tenant.
 */
const DEFAULT_TENANT_TIMEZONE = 'America/Bogota';

/** Format a Date as 'YYYY-MM-DD' for SQL date literals. */
export function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Format a Date as 'YYYY-MM-DD' for URL query params and display. Same wire shape as dateLit, kept as a distinct symbol for non-SQL callers. */
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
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

// ============================================================================
// Tenant-TZ-aware helpers
// ----------------------------------------------------------------------------
// Why these exist: any code that derives a date from "now" (today, yesterday,
// N days ago, first of current month, etc.) must interpret "now" in the
// tenant's local calendar, not UTC. Otherwise a Colombian user opening the
// app at 20:00 local time (= 01:00 UTC next day) sees the chart end on
// "yesterday UTC" which is still TODAY for them — drawing the artifact drop
// to ~zero on the last bar.
//
// The returned Date is always UTC-midnight of the resolved calendar day.
// SQL consumes it as a plain date literal (YYYY-MM-DD via dateLit).
// ============================================================================

/**
 * The calendar date "today" in the tenant timezone, expressed as UTC midnight.
 * Base helper from which all other tenant-aware date math derives.
 */
export function todayInTenantTz(
  now = new Date(),
  timeZone: string = DEFAULT_TENANT_TIMEZONE,
): Date {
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
  return new Date(Date.UTC(yyyy, mm - 1, dd));
}

/**
 * "Yesterday at 00:00 UTC" interpreted from the tenant's local timezone.
 * Default upper bound (`to`) of all date filters and presets — excludes
 * D-0 to avoid the visual drop from in-progress Azure CM ingestion.
 */
export function endOfYesterdayInTenantTz(
  now = new Date(),
  timeZone: string = DEFAULT_TENANT_TIMEZONE,
): Date {
  return new Date(todayInTenantTz(now, timeZone).getTime() - 86_400_000);
}

/**
 * N days ago in the tenant timezone, as UTC midnight. Replaces UTC-based
 * `lastNDays`. `n=0` returns today, `n=1` returns yesterday, etc.
 */
export function daysAgoInTenantTz(
  n: number,
  now = new Date(),
  timeZone: string = DEFAULT_TENANT_TIMEZONE,
): Date {
  return new Date(todayInTenantTz(now, timeZone).getTime() - n * 86_400_000);
}

/**
 * First day of the current month in the tenant timezone, as UTC midnight.
 * Replaces UTC-based default of `firstOfMonth()` (which read getUTCMonth
 * of `new Date()`).
 */
export function firstOfMonthInTenantTz(
  now = new Date(),
  timeZone: string = DEFAULT_TENANT_TIMEZONE,
): Date {
  const today = todayInTenantTz(now, timeZone);
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
}

/**
 * Last day of the current month in the tenant timezone, as UTC midnight.
 */
export function lastDayOfMonthInTenantTz(
  now = new Date(),
  timeZone: string = DEFAULT_TENANT_TIMEZONE,
): Date {
  const today = todayInTenantTz(now, timeZone);
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
}

/**
 * First day of the NEXT month in the tenant timezone, as UTC midnight.
 * Use as the exclusive upper bound in date-range filters:
 *   WHERE ChargePeriodStart >= monthStartISO AND ChargePeriodStart < monthEndISO
 * This prevents a stale monthStart (captured across a month boundary) from
 * silently aggregating the following month's data.
 */
export function firstOfNextMonthInTenantTz(
  now = new Date(),
  timeZone: string = DEFAULT_TENANT_TIMEZONE,
): Date {
  const today = todayInTenantTz(now, timeZone);
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
}

// ============================================================================
// Backward-compatible aliases
// ----------------------------------------------------------------------------
// These keep existing call-sites working while we migrate. They default to
// tenant tz when called without arguments (which is the only case where the
// old UTC behavior was actually wrong). Call-sites passing an explicit Date
// argument are unaffected — the date math is purely on the provided date.
// ============================================================================

/**
 * First-of-month for the given date, as UTC midnight. If `d` is omitted,
 * uses TODAY in the tenant timezone (not UTC) — the only difference vs the
 * pre-2026-05-22 behavior.
 */
export function firstOfMonth(d?: Date): Date {
  if (d === undefined) return firstOfMonthInTenantTz();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

/**
 * @deprecated since 2026-05-22 — alias of `endOfYesterdayInTenantTz`.
 * Kept so existing imports keep working during the migration.
 */
export function endOfYesterdayUtc(now = new Date()): Date {
  return endOfYesterdayInTenantTz(now);
}
