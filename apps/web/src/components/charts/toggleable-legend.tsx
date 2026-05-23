'use client';

import { cn } from '@/lib/utils';

/**
 * Legend interactivo: click en un item oculta/muestra esa serie en el chart.
 * Patrón estándar de FinOps tooling (Datadog, Stripe, Linear, Tremor) — le da
 * poder al power user de aislar series cuando el contraste de la paleta
 * brand no alcanza para distinguir 5 categorías simultáneas.
 *
 * Usado vía Recharts `<Legend content={(props) => <ToggleableLegend ... />}>`.
 */

interface LegendPayloadItem {
  value?: string | number;
  color?: string;
  // Recharts puede pasar dataKey como string/number o como function accessor;
  // ampliamos el tipo para evitar TS2322. En la práctica de FinAiOps siempre
  // viene como string (los charts usan dataKey={categoryName}).
  dataKey?: string | number | ((obj: unknown) => unknown);
}

interface ToggleableLegendProps {
  payload?: readonly LegendPayloadItem[];
  hidden: Set<string>;
  onToggle: (key: string) => void;
}

export function ToggleableLegend({ payload, hidden, onToggle }: ToggleableLegendProps) {
  if (!payload?.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs select-none">
      {payload.map((entry) => {
        const key = String(entry.dataKey ?? entry.value ?? '');
        if (!key) return null;
        const isHidden = hidden.has(key);
        return (
          <li key={key}>
            <button
              type="button"
              onClick={() => onToggle(key)}
              aria-pressed={!isHidden}
              className={cn(
                'hover:bg-muted/60 focus-visible:ring-ring/50 flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 transition-opacity focus-visible:ring-2 focus-visible:outline-none',
                isHidden ? 'opacity-40' : 'opacity-100',
              )}
            >
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-sm"
                style={{ backgroundColor: entry.color }}
              />
              <span className={cn(isHidden && 'line-through')}>{String(entry.value ?? '')}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
