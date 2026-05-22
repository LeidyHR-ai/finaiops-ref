import { Card } from '@/components/ui/card';
import { makeFormatter } from '@/lib/util/format';

export interface BarListItem {
  name: string;
  value: number;
}

export interface BarListCardProps {
  title: string;
  data: BarListItem[];
  currency?: string;
  formatter?: 'currency' | 'percent' | 'number';
}

export function BarListCard({
  title,
  data,
  currency = 'USD',
  formatter = 'currency',
}: BarListCardProps) {
  const fmt = makeFormatter(formatter, currency);
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <div className="space-y-2">
        {data.map((d) => (
          <div key={d.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="relative">
              <div className="bg-muted h-7 rounded">
                <div
                  className="bg-primary/80 h-full rounded"
                  style={{ width: `${(d.value / max) * 100}%` }}
                />
              </div>
              <div className="absolute inset-y-0 left-2 flex items-center text-xs">{d.name}</div>
            </div>
            <span className="text-muted-foreground text-xs tabular-nums">{fmt(d.value)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
