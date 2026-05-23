import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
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
  /**
   * Cantidad de barras top que se destacan en color brand. Resto va a
   * muted-foreground/30 para que el ojo encuentre lo importante. Pasar 0
   * para volver al comportamiento uniforme.
   */
  highlightCount?: number;
}

export function BarListCard({
  title,
  data,
  currency = 'USD',
  formatter = 'currency',
  highlightCount = 3,
}: BarListCardProps) {
  const fmt = makeFormatter(formatter, currency);
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <div className="space-y-2">
        {data.map((d, i) => {
          const isHighlighted = i < highlightCount;
          return (
            <div key={d.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <div className="relative">
                <div className="bg-muted h-7 rounded">
                  <div
                    className={cn(
                      'h-full rounded transition-colors',
                      isHighlighted ? 'bg-primary' : 'bg-muted-foreground/30',
                    )}
                    style={{ width: `${(d.value / max) * 100}%` }}
                  />
                </div>
                <div className="absolute inset-y-0 left-2 flex items-center text-xs">{d.name}</div>
              </div>
              <span className="text-muted-foreground text-xs tabular-nums">{fmt(d.value)}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
