'use client';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useGlobalFilters } from '@/lib/filters/use-global-filters';

interface Preset {
  label: string;
  daysBack: number;
}

const PRESETS: Preset[] = [
  { label: 'Últimos 7 días', daysBack: 7 },
  { label: 'Últimos 30 días', daysBack: 30 },
  { label: 'Últimos 90 días', daysBack: 90 },
  { label: 'Mes en curso', daysBack: -1 },
  { label: 'Mes anterior', daysBack: -2 },
  { label: 'Año en curso', daysBack: -3 },
];

function rangeFor(preset: Preset): { from: Date; to: Date } {
  const today = new Date();
  if (preset.daysBack === -1) {
    return {
      from: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)),
      to: today,
    };
  }
  if (preset.daysBack === -2) {
    return {
      from: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)),
      to: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0)),
    };
  }
  if (preset.daysBack === -3) {
    return { from: new Date(Date.UTC(today.getUTCFullYear(), 0, 1)), to: today };
  }
  const from = new Date(today);
  from.setUTCDate(from.getUTCDate() - preset.daysBack);
  return { from, to: today };
}

function fmtDay(d: Date | null): string {
  return d ? d.toISOString().slice(0, 10) : '—';
}

function toInputValue(d: Date | null): string {
  return d ? d.toISOString().slice(0, 10) : '';
}

function fromInputValue(s: string): Date | null {
  if (!s) return null;
  const d = new Date(s + 'T00:00:00.000Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

export function DateRangeFilter() {
  const [filters, setFilters] = useGlobalFilters();

  const label =
    filters.from && filters.to ? `${fmtDay(filters.from)} → ${fmtDay(filters.to)}` : 'Mes en curso';

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="h-7 px-3 text-xs" />}>
        {label}
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2" align="start">
        <div className="mb-2 px-2 text-xs font-medium">Período</div>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              const { from, to } = rangeFor(p);
              setFilters({ from, to });
            }}
            className="hover:bg-accent block w-full rounded-md px-2 py-1.5 text-left text-sm"
          >
            {p.label}
          </button>
        ))}
        <div className="mt-2 border-t pt-2">
          <div className="text-muted-foreground mb-1 px-2 text-xs">Personalizado</div>
          <div className="flex flex-col gap-1 px-2">
            <label className="text-muted-foreground text-[10px]">Desde</label>
            <input
              type="date"
              value={toInputValue(filters.from)}
              onChange={(e) => setFilters({ from: fromInputValue(e.target.value) })}
              className="rounded border px-2 py-1 text-xs"
            />
            <label className="text-muted-foreground text-[10px]">Hasta</label>
            <input
              type="date"
              value={toInputValue(filters.to)}
              onChange={(e) => setFilters({ to: fromInputValue(e.target.value) })}
              className="rounded border px-2 py-1 text-xs"
            />
          </div>
        </div>
        {(filters.from || filters.to) && (
          <div className="mt-2 border-t pt-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground h-7 w-full text-xs"
              onClick={() => setFilters({ from: null, to: null })}
            >
              Limpiar
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
