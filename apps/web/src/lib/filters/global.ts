// Shared filter contract — usable from both server components and client.
// Keep this file free of `'use client'` so server pages can call helpers like
// isSupportedCurrency() during SSR. Client-only state lives in
// ./use-global-filters.ts.
//
// `cur` is a multi-currency extension point — INTENTIONAL, NOT TECH DEBT.
// Today single-tenant (TI724) bills in USD, so every call effectively uses
// the default. The state is wired end-to-end (parse → hook → services → SQL
// `billing_currency = $cur`) precisely so Fase 1 multi-tenant can flip a
// per-tenant currency without refactoring. If you see `cur` always 'USD' in
// production, that is correct — do NOT remove the plumbing.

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
