'use client';

import { useState } from 'react';
import { useExplorerState } from '@/lib/explorer/use-explorer-state';
import { findColumn } from '@/lib/explorer/focus-columns';
import { AddFilterPopover } from './add-filter-popover';
import { X } from 'lucide-react';

export function FilterPanel() {
  const [state, setState] = useExplorerState();
  const [adding, setAdding] = useState(false);

  function removeFilter(column: string) {
    setState({ filters: state.filters.filter((f) => f.column !== column) });
  }

  function clearAll() {
    setState({ filters: [] });
  }

  return (
    <div className="bg-card w-56 shrink-0 space-y-2 rounded-md border p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-muted-foreground text-xs font-medium uppercase">Filtros</h3>
        {state.filters.length > 0 && (
          <button
            type="button"
            onClick={clearAll}
            className="text-muted-foreground hover:text-foreground text-[10px] underline"
          >
            limpiar todos
          </button>
        )}
      </div>
      {state.filters.length === 0 && (
        <p className="text-muted-foreground text-xs">Sin filtros activos.</p>
      )}
      {state.filters.map((f) => (
        <div key={f.column} className="text-xs">
          <div className="flex items-center justify-between">
            <strong>{findColumn(f.column)?.label ?? f.column}</strong>
            <button onClick={() => removeFilter(f.column)} type="button">
              <X className="h-3 w-3" />
            </button>
          </div>
          <p className="text-muted-foreground truncate">
            {f.values.length === 0 ? '(cualquiera)' : f.values.join(', ')}
          </p>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="hover:bg-accent w-full rounded border px-2 py-1 text-xs"
      >
        + Agregar filtro
      </button>
      {adding && <AddFilterPopover onClose={() => setAdding(false)} />}
    </div>
  );
}
