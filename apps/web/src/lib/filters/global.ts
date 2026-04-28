// Shared filter contract — usable from both server components and client.
// Keep this file free of `'use client'` so server pages can call helpers like
// isSupportedCurrency() during SSR. Client-only state lives in
// ./use-global-filters.ts.

export const SUPPORTED_CURRENCIES = ['USD', 'COP', 'MXN', 'EUR'] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];
export const DEFAULT_CURRENCY: SupportedCurrency = 'USD';

export function isSupportedCurrency(s: string | undefined | null): s is SupportedCurrency {
  return !!s && (SUPPORTED_CURRENCIES as readonly string[]).includes(s);
}

export interface GlobalFilters {
  subs: string[];
  from: Date | null;
  to: Date | null;
  cur: string;
}
