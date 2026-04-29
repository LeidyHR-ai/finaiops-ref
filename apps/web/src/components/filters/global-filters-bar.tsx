'use client';

import { SubAccountFilter } from './sub-account-filter';
import { DateRangeFilter } from './date-range-filter';

export function GlobalFiltersBar() {
  return (
    <div className="flex items-center gap-2">
      <SubAccountFilter />
      <DateRangeFilter />
    </div>
  );
}
