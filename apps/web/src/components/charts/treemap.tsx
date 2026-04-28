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
  valueFormatter?: (n: number) => string;
  height?: number;
}

export function TreemapCard({ title, data, valueFormatter, height = 360 }: TreemapCardProps) {
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <RechartsTreemap data={data} dataKey="size" stroke="#fff" fill="#0ea5e9">
          <Tooltip
            formatter={(v: unknown) => (valueFormatter ? valueFormatter(Number(v)) : String(v))}
          />
        </RechartsTreemap>
      </ResponsiveContainer>
    </Card>
  );
}
