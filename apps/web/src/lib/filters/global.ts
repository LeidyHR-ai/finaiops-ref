'use client';

import { parseAsArrayOf, parseAsIsoDate, parseAsString, useQueryStates } from 'nuqs';

export const globalFilterDefs = {
  subs: parseAsArrayOf(parseAsString).withDefault([]),
  from: parseAsIsoDate,
  to: parseAsIsoDate,
  cur: parseAsString.withDefault('USD'),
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
