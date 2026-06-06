import type { ReactNode } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';

/**
 * Wave 2 hero pattern: una sola Card densa con eyebrow + cifra primaria $X +
 * sub-line de contexto + secondary line opcional (típicamente link al desglose)
 * + footnote opcional (caso warning parcial) + CTA opcional (caso sin contrato).
 *
 * Diseñado para reuso entre /tag-quality/overview (variant='overview', cifra 24px)
 * y /tag-quality/contract (variant='contract', cifra 30px — refuerza que /contract
 * es el hogar del activo nuclear).
 *
 * Reglas DESIGN.md cumplidas:
 *  - Card primitive (rounded-xl + ring-1 + bg-card) sin redeclarar
 *  - Sin shadow decorativo
 *  - Cifra con tabular-nums (Regla del Cifrado Tabular)
 *  - Sin grid de KPI tiles uniformes (anti-ref #1)
 *  - Sin gradient text, sin glass (anti-ref #4)
 */

interface HeroStripCta {
  label: string;
  href: string;
}

interface HeroStripProps {
  variant: 'overview' | 'contract';
  eyebrow: string;
  primaryValue: string;
  subLine?: ReactNode;
  secondaryLine?: ReactNode;
  footnote?: string;
  cta?: HeroStripCta;
}

export function HeroStrip({
  variant,
  eyebrow,
  primaryValue,
  subLine,
  secondaryLine,
  footnote,
  cta,
}: HeroStripProps) {
  const primarySize = variant === 'contract' ? 'text-3xl' : 'text-2xl';

  return (
    <Card className="px-6">
      <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {eyebrow}
      </div>
      <div className={`${primarySize} mt-2 font-semibold tabular-nums`}>{primaryValue}</div>
      {subLine && <div className="text-muted-foreground mt-2 text-sm">{subLine}</div>}
      {secondaryLine && <div className="mt-3 text-sm">{secondaryLine}</div>}
      {footnote && <div className="text-muted-foreground mt-3 text-xs italic">{footnote}</div>}
      {cta && (
        <div className="mt-4">
          <Link href={cta.href} className={buttonVariants({ variant: 'default' })}>
            {cta.label}
          </Link>
        </div>
      )}
    </Card>
  );
}
