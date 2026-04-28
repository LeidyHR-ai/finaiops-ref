'use client';

import { parseAsArrayOf, parseAsIsoDate, parseAsString, useQueryStates } from 'nuqs';

export const SUPPORTED_CURRENCIES = ['USD', 'COP', 'MXN', 'EUR'] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];
export const DEFAULT_CURRENCY: SupportedCurrency = 'USD';

export function isSupportedCurrency(s: string | undefined | null): s is SupportedCurrency {
  return !!s && (SUPPORTED_CURRENCIES as readonly string[]).includes(s);
}

export const globalFilterDefs = {
  subs: parseAsArrayOf(parseAsString).withDefault([]),
  from: parseAsIsoDate,
  to: parseAsIsoDate,
  cur: parseAsString.withDefault(DEFAULT_CURRENCY),
};

export function useGlobalFilters() {
  return useQueryStates(globalFilterDefs);
}

export interface GlobalFilters {
  subs: string[];
  from: Date | null;
  to: Date | null;
  cur: string;
}
