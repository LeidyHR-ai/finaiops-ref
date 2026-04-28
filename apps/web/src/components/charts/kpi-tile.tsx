import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface KpiTileProps {
  label: string;
  value: string;
  delta?: { value: string; positive: boolean };
  href?: string;
}

export function KpiTile({ label, value, delta, href }: KpiTileProps) {
  const content = (
    <Card className={cn('p-4', href && 'hover:bg-accent/40 cursor-pointer transition-colors')}>
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className="mt-2 text-2xl font-semibold">{value}</div>
      {delta && (
        <div className={cn('mt-1 text-sm', delta.positive ? 'text-emerald-600' : 'text-red-600')}>
          {delta.positive ? '↑' : '↓'} {delta.value}
        </div>
      )}
    </Card>
  );
  if (href) {
    return (
      <Link href={href} className="block">
        {content}
      </Link>
    );
  }
  return content;
}
