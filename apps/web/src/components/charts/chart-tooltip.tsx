'use client';

/**
 * Tooltip custom para charts Recharts (area/line/bar). Reemplaza el default
 * blanco-con-borde-duro de Recharts por uno alineado al sistema de diseño
 * (DESIGN.md §5 Charts.Tooltips: bg-popover, rounded-md, sin shadow, sin pico).
 *
 * Layout: label de período arriba (muted), después una fila por serie con
 * swatch + nombre + valor en mono right-aligned para fácil comparación
 * visual entre líneas (DESIGN.md Regla del Cifrado Tabular).
 */

interface ChartTooltipPayloadItem {
  // ValueType de Recharts incluye arrays (para ranges); en FinAiOps siempre
  // viene como number en charts categóricos, pero ampliamos para evitar
  // TS2322. El render maneja non-number con fallback a String().
  value?: number | string | readonly (string | number)[];
  name?: string | number;
  color?: string;
  // Mismo patrón que toggleable-legend.tsx: dataKey puede ser function accessor.
  dataKey?: string | number | ((obj: unknown) => unknown);
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: readonly ChartTooltipPayloadItem[];
  label?: string | number;
  formatter?: (v: number) => string;
}

export function ChartTooltip({ active, payload, label, formatter }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-popover text-popover-foreground ring-foreground/10 rounded-md border px-3 py-2 text-xs ring-1">
      {label !== undefined && label !== '' && (
        <div className="text-muted-foreground mb-1.5 font-medium">{String(label)}</div>
      )}
      <ul className="min-w-36 space-y-1">
        {payload.map((entry, idx) => {
          const key = String(entry.dataKey ?? entry.name ?? idx);
          const numericValue = typeof entry.value === 'number' ? entry.value : Number(entry.value);
          const formattedValue =
            formatter && Number.isFinite(numericValue)
              ? formatter(numericValue)
              : String(entry.value ?? '');
          return (
            <li key={key} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: entry.color }}
              />
              <span className="text-foreground flex-1">{String(entry.name ?? '')}</span>
              <span className="text-foreground ml-3 font-mono tabular-nums">{formattedValue}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
