'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useGlobalFilters } from '@/lib/filters/global';

const CURRENCIES = ['USD', 'COP', 'MXN', 'EUR'];

export function CurrencyFilter() {
  const [filters, setFilters] = useGlobalFilters();
  return (
    <Select value={filters.cur || 'USD'} onValueChange={(v) => setFilters({ cur: v })}>
      <SelectTrigger className="h-7 w-20 px-2 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {CURRENCIES.map((c) => (
          <SelectItem key={c} value={c}>
            {c}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
