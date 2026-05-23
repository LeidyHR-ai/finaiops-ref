'use client';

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
import { makeFormatter } from '@/lib/util/format';

export interface AreaChartCardProps {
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
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey={index} tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmt(Number(v))} />
          <Tooltip formatter={(v: unknown) => fmt(Number(v))} />
          <Legend />
          {categories.map((c, i) => (
            <Area
              key={c}
              type="monotone"
              dataKey={c}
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
