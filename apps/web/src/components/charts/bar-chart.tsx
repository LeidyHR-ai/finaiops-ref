'use client';

import { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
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

export interface BarChartCardProps {
  title: string;
  data: Array<Record<string, unknown>>;
  index: string;
  categories: string[];
  currency?: string;
  formatter?: 'currency' | 'percent' | 'number';
  height?: number;
  colors?: string[];
  stacked?: boolean;
}

// Paleta brand TI724 vía CSS vars — ver area-chart.tsx para detalle.
const DEFAULT_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

export function BarChartCard({
  title,
  data,
  index,
  categories,
  currency = 'USD',
  formatter = 'currency',
  height = 320,
  colors = DEFAULT_COLORS,
  stacked = false,
}: BarChartCardProps) {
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
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data}>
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
            <Bar
              key={c}
              dataKey={c}
              hide={hidden.has(c)}
              stackId={stacked ? '1' : undefined}
              fill={colors[i % colors.length]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}
