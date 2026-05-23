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

const COLORS = [
  '#0ea5e9',
  '#f59e0b',
  '#10b981',
  '#a855f7',
  '#ef4444',
  '#06b6d4',
  '#fb7185',
  '#22c55e',
  '#eab308',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
  '#84cc16',
  '#ec4899',
  '#0284c7',
  '#a3a3a3',
  '#dc2626',
  '#16a34a',
  '#7c3aed',
  '#0891b2',
];

interface Props {
  title: string;
  data: Array<Record<string, unknown>>;
  categories: string[];
  currency: string;
  height?: number;
}

function fmtCurrency(currency: string) {
  const f = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  });
  return (n: number) => f.format(n);
}

export function ExplorerStackedBar({ title, data, categories, currency, height = 360 }: Props) {
  const fmt = fmtCurrency(currency);
  const cats = categories.length > 0 ? categories : ['Total'];
  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
          <XAxis dataKey="period" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmt(Number(v))} />
          <Tooltip formatter={(v: unknown) => fmt(Number(v))} />
          <Legend />
          {cats.map((c, i) => (
            <Bar key={c} dataKey={c} stackId="1" fill={COLORS[i % COLORS.length]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}
