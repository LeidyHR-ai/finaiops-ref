'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES } from '@/lib/filters/global';
import { useGlobalFilters } from '@/lib/filters/use-global-filters';

export function CurrencyFilter() {
  const [filters, setFilters] = useGlobalFilters();
  return (
    <Select value={filters.cur || DEFAULT_CURRENCY} onValueChange={(v) => setFilters({ cur: v })}>
      <SelectTrigger className="h-7 w-20 px-2 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {SUPPORTED_CURRENCIES.map((c) => (
          <SelectItem key={c} value={c}>
            {c}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
