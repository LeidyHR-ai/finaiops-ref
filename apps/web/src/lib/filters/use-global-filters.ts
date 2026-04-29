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
  // shallow: false → URL change triggers a server re-render so the
  // dashboard data refetches automatically. Without this, clicking a
  // filter only updated the URL and the user had to press Enter to see
  // new numbers.
  return useQueryStates(globalFilterDefs, { shallow: false });
}
