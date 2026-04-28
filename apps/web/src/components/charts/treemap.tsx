'use client';

import { ResponsiveContainer, Treemap as RechartsTreemap, Tooltip } from 'recharts';
import { Card } from '@/components/ui/card';

export interface TreemapItem {
  name: string;
  size: number;
  delta?: number;
  [key: string]: unknown;
}

export interface TreemapCardProps {
  title: string;
  data: TreemapItem[];
  currency?: string;
  formatter?: 'currency' | 'percent' | 'number';
  height?: number;
}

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

export function TreemapCard({
  title,
  data,
  currency = 'USD',
  formatter = 'currency',
  height = 360,
}: TreemapCardProps) {
  const fmt = makeFormatter(formatter, currency);
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <RechartsTreemap data={data} dataKey="size" stroke="#fff" fill="#0ea5e9">
          <Tooltip formatter={(v: unknown) => fmt(Number(v))} />
        </RechartsTreemap>
      </ResponsiveContainer>
    </Card>
  );
}
