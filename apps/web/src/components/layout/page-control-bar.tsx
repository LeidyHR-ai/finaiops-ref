import type { ReactNode } from 'react';
import { DateRangeInline } from '@/components/filters/date-range-inline';
import { SubAccountFilter } from '@/components/filters/sub-account-filter';

interface Props {
  children?: ReactNode;
}

// Botonera por página: scope (período + subscriptions) a la izquierda + palancas
// locales (children) a la derecha. Reemplaza al GlobalFiltersBar del topbar para
// las páginas que lo adopten (estrategia "page-level filter bar").
export function PageControlBar({ children }: Props) {
  return (
    <div className="bg-card flex flex-wrap items-end gap-3 rounded-md border p-3">
      <DateRangeInline />
      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Subs</label>
        <SubAccountFilter />
      </div>
      {children}
    </div>
  );
}
