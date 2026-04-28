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

export interface LineChartCardProps {
  title: string;
  data: Array<Record<string, unknown>>;
  index: string;
  categories: string[];
  valueFormatter?: (n: number) => string;
  height?: number;
  colors?: string[];
}

const DEFAULT_COLORS = ['#0ea5e9', '#f59e0b', '#10b981', '#a855f7', '#ef4444', '#06b6d4'];

export function LineChartCard({
  title,
  data,
  index,
  categories,
  valueFormatter,
  height = 320,
  colors = DEFAULT_COLORS,
}: LineChartCardProps) {
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data}>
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
