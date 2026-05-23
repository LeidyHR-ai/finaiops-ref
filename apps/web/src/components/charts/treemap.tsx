'use client';

import { ResponsiveContainer, Treemap as RechartsTreemap, Tooltip } from 'recharts';
import { Card } from '@/components/ui/card';
import { makeFormatter } from '@/lib/util/format';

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
        <RechartsTreemap data={data} dataKey="size" stroke="var(--card)" fill="var(--chart-1)">
          <Tooltip formatter={(v: unknown) => fmt(Number(v))} />
        </RechartsTreemap>
      </ResponsiveContainer>
    </Card>
  );
}
