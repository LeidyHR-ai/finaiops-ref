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
  currency?: string;
  formatter?: 'currency' | 'percent' | 'number';
  height?: number;
  colors?: string[];
  stacked?: boolean;
}

const DEFAULT_COLORS = ['#0ea5e9', '#f59e0b', '#10b981', '#a855f7', '#ef4444', '#06b6d4'];

function makeFormatter(formatter: 'currency' | 'percent' | 'number', currency: string) {
  if (formatter === 'currency') {
    const f = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    });
    return (n: number) => f.format(n);
  }
  if (formatter === 'percent') return (n: number) => `${n.toFixed(1)}%`;
  const f = new Intl.NumberFormat('en-US');
  return (n: number) => f.format(n);
}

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
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
          <XAxis dataKey={index} tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmt(Number(v))} />
          <Tooltip formatter={(v: unknown) => fmt(Number(v))} />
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
