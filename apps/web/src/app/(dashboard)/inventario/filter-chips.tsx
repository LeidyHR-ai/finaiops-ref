'use client';

import type { InventoryChipId } from '@/lib/inventory/types';

interface FilterChipsProps {
  counts: Record<InventoryChipId, number>;
  selected: InventoryChipId[];
  totalCount: number;
  onToggle: (id: InventoryChipId) => void;
  onClear: () => void;
}

type ChipDef = {
  id: Exclude<InventoryChipId, 'all'>;
  label: string;
  showCount: boolean;
};

const CHIPS: ChipDef[] = [
  { id: 'untagged', label: 'Sin tags', showCount: true },
  { id: 'stopped-paying', label: 'Apagado pagando', showCount: true },
  { id: 'over-year', label: 'Mas de 1 ano', showCount: true },
  { id: 'new-this-month', label: 'Nuevos este mes', showCount: true },
  { id: 'top-cost', label: 'Top 10 mas caros', showCount: false },
];

const BASE = 'px-3 py-1 rounded-md text-xs border transition-colors';
const ACTIVE = 'bg-primary text-primary-foreground border-primary';
const INACTIVE = 'bg-background text-foreground border-border hover:bg-muted';

function FilterChips({ counts, selected, totalCount, onToggle, onClear }: FilterChipsProps) {
  const allActive = selected.length === 0;

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={onClear}
        aria-pressed={allActive}
        className={`${BASE} ${allActive ? ACTIVE : INACTIVE}`}
      >
        <span>Todos</span>
        <span className="mx-1 opacity-60">·</span>
        <span className="font-mono tabular-nums">{totalCount}</span>
      </button>

      {CHIPS.map((chip) => {
        const isActive = selected.includes(chip.id);
        const count = counts[chip.id] ?? 0;
        return (
          <button
            key={chip.id}
            type="button"
            onClick={() => onToggle(chip.id)}
            aria-pressed={isActive}
            className={`${BASE} ${isActive ? ACTIVE : INACTIVE}`}
          >
            <span>{chip.label}</span>
            {chip.showCount ? (
              <>
                <span className="mx-1 opacity-60">·</span>
                <span className="font-mono tabular-nums">{count}</span>
              </>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export default FilterChips;
