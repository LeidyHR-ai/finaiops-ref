'use client';

import { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { Card } from '@/components/ui/card';
import { ToggleableLegend } from '@/components/charts/toggleable-legend';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { makeFormatter } from '@/lib/util/format';

export interface AreaChartCardProps {
  title: string;
  /**
   * Línea opcional debajo del título — útil para comunicar el estado de los
   * datos sin necesidad de tooltip (ej. "Último día parcial hasta cierre
   * 10:00 UTC"). Honra Principle 3 de PRODUCT.md (honestidad de datos).
   */
  subtitle?: string;
  data: Array<Record<string, unknown>>;
  index: string;
  categories: string[];
  currency?: string;
  formatter?: 'currency' | 'percent' | 'number';
  height?: number;
  colors?: string[];
  stacked?: boolean;
}

// Paleta brand TI724 vía CSS vars — se adaptan automáticamente light/dark
// (en dark, chart-1 flipea de Teal Asesor a Cyan Activo, etc. Ver globals.css).
// Si una categoría 6+ aparece, hace wrap a chart-1 — limitar callers a 5 series.
const DEFAULT_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

export function AreaChartCard({
  title,
  subtitle,
  data,
  index,
  categories,
  currency = 'USD',
  formatter = 'currency',
  height = 320,
  colors = DEFAULT_COLORS,
  stacked = true,
}: AreaChartCardProps) {
  const fmt = makeFormatter(formatter, currency);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <Card className="p-4">
      <div className="mb-4">
        <h3 className="text-sm font-medium">{title}</h3>
        {subtitle && <p className="text-muted-foreground mt-0.5 text-xs">{subtitle}</p>}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey={index} tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmt(Number(v))} />
          <Tooltip
            content={(props) => (
              <ChartTooltip
                active={props.active}
                payload={props.payload}
                label={props.label}
                formatter={fmt}
              />
            )}
          />
          <Legend
            content={(props) => (
              <ToggleableLegend payload={props.payload} hidden={hidden} onToggle={toggle} />
            )}
          />
          {categories.map((c, i) => (
            <Area
              key={c}
              type="monotone"
              dataKey={c}
              hide={hidden.has(c)}
              stackId={stacked ? '1' : undefined}
              stroke={colors[i % colors.length]}
              fill={colors[i % colors.length]}
              fillOpacity={0.85}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </Card>
  );
}
