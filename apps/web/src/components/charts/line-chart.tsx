'use client';

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { Card } from '@/components/ui/card';
import { makeFormatter } from '@/lib/util/format';

export interface LineChartCardProps {
  title: string;
  data: Array<Record<string, unknown>>;
  index: string;
  categories: string[];
  currency?: string;
  formatter?: 'currency' | 'percent' | 'number';
  height?: number;
  colors?: string[];
}

// Paleta brand TI724 vía CSS vars — ver area-chart.tsx para detalle.
const DEFAULT_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

export function LineChartCard({
  title,
  data,
  index,
  categories,
  currency = 'USD',
  formatter = 'currency',
  height = 320,
  colors = DEFAULT_COLORS,
}: LineChartCardProps) {
  const fmt = makeFormatter(formatter, currency);
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey={index} tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmt(Number(v))} />
          <Tooltip formatter={(v: unknown) => fmt(Number(v))} />
          <Legend />
          {categories.map((c, i) => (
            <Line
              key={c}
              type="monotone"
              dataKey={c}
              stroke={colors[i % colors.length]}
              dot={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </Card>
  );
}
