'use client';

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

export interface BarChartCardProps {
  title: string;
  data: Array<Record<string, unknown>>;
  index: string;
  categories: string[];
  valueFormatter?: (n: number) => string;
  height?: number;
  colors?: string[];
  stacked?: boolean;
}

const DEFAULT_COLORS = ['#0ea5e9', '#f59e0b', '#10b981', '#a855f7', '#ef4444', '#06b6d4'];

export function BarChartCard({
  title,
  data,
  index,
  categories,
  valueFormatter,
  height = 320,
  colors = DEFAULT_COLORS,
  stacked = false,
}: BarChartCardProps) {
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
          <XAxis dataKey={index} tick={{ fontSize: 11 }} />
          <YAxis
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => (valueFormatter ? valueFormatter(Number(v)) : String(v))}
          />
          <Tooltip
            formatter={(v: unknown) => (valueFormatter ? valueFormatter(Number(v)) : String(v))}
          />
          <Legend />
          {categories.map((c, i) => (
            <Bar
              key={c}
              dataKey={c}
              stackId={stacked ? '1' : undefined}
              fill={colors[i % colors.length]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}
