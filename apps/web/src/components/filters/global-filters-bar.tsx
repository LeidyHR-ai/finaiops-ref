'use client';

import { useGlobalFilters } from '@/lib/filters/global';

export function GlobalFiltersBar() {
  const [filters] = useGlobalFilters();
  const subsLabel = filters.subs.length === 0 ? 'Todas las subs' : `${filters.subs.length} subs`;
  const dateLabel =
    filters.from && filters.to
      ? `${filters.from.toISOString().slice(0, 10)} → ${filters.to.toISOString().slice(0, 10)}`
      : 'Mes en curso';
  return (
    <div className="text-muted-foreground flex items-center gap-3 text-sm">
      <span className="bg-muted rounded-full px-3 py-1">{subsLabel}</span>
      <span className="bg-muted rounded-full px-3 py-1">{dateLabel}</span>
      <span className="bg-muted rounded-full px-3 py-1">{filters.cur}</span>
    </div>
  );
}
