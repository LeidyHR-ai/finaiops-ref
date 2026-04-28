'use client';

import { parseAsArrayOf, parseAsIsoDate, parseAsString, useQueryStates } from 'nuqs';
import { DEFAULT_CURRENCY } from './global';

export const globalFilterDefs = {
  subs: parseAsArrayOf(parseAsString).withDefault([]),
  from: parseAsIsoDate,
  to: parseAsIsoDate,
  cur: parseAsString.withDefault(DEFAULT_CURRENCY),
};

export function useGlobalFilters() {
  return useQueryStates(globalFilterDefs);
}
