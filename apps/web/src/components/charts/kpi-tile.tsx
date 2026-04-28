import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface KpiTileProps {
  label: string;
  value: string;
  delta?: { value: string; positive: boolean };
}

export function KpiTile({ label, value, delta }: KpiTileProps) {
  return (
    <Card className="p-4">
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className="mt-2 text-2xl font-semibold">{value}</div>
      {delta && (
        <div className={cn('mt-1 text-sm', delta.positive ? 'text-emerald-600' : 'text-red-600')}>
          {delta.positive ? '↑' : '↓'} {delta.value}
        </div>
      )}
    </Card>
  );
}
