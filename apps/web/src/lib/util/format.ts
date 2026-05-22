/**
 * Build a number formatter for chart axes/tooltips.
 *
 * - `currency`: Intl currency format pinned to en-US, no fractional units.
 * - `percent`: one-decimal percent with trailing `%`.
 * - `number`: Intl decimal format pinned to en-US (thousands grouping).
 *
 * Locale is pinned to en-US so the same numbers render identically across
 * client environments — chart axes must not flip thousands separators by
 * browser locale.
 */
export function makeFormatter(
  formatter: 'currency' | 'percent' | 'number',
  currency: string,
): (n: number) => string {
  if (formatter === 'currency') {
    const f = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    });
    return (n: number) => f.format(n);
  }
  if (formatter === 'percent') {
    return (n: number) => `${n.toFixed(1)}%`;
  }
  const f = new Intl.NumberFormat('en-US');
  return (n: number) => f.format(n);
}
