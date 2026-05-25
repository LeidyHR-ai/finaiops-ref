import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { HelpHint } from '@/components/common/help-hint';
import { cn } from '@/lib/utils';

interface KpiDelta {
  value: string;
  direction: 'up' | 'down';
  tone: 'good' | 'bad';
}

interface KpiTileProps {
  label: string;
  value: string;
  delta?: KpiDelta;
  href?: string;
  /**
   * Texto explicativo opcional renderizado como tooltip de un InfoIcon
   * al lado del label. Útil para conceptos que el CFO/Lucía no conoce
   * de antemano (ej. "Cobertura tags") — el power user ignora el ícono.
   */
  hint?: string;
}

export function KpiTile({ label, value, delta, href, hint }: KpiTileProps) {
  const content = (
    <Card className={cn('p-4', href && 'hover:bg-accent/40 cursor-pointer transition-colors')}>
      <div className="text-muted-foreground flex items-center gap-1 text-xs font-medium tracking-[0.01em]">
        <span>{label}</span>
        {hint && <HelpHint ariaLabel={`Explicación de ${label}`}>{hint}</HelpHint>}
      </div>
      <div className="mt-2 text-2xl font-semibold">{value}</div>
      {delta && (
        <div
          className={cn(
            'mt-1 text-sm',
            delta.tone === 'good' ? 'text-emerald-600' : 'text-red-600',
          )}
        >
          {delta.direction === 'up' ? '↑' : '↓'} {delta.value}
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
