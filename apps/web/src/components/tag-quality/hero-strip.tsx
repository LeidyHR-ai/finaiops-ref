import type { ReactNode } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';

/**
 * Wave 2 hero pattern: una sola Card densa con eyebrow + cifra primaria $X +
 * sub-line de contexto + secondary line opcional (típicamente link al desglose)
 * + footnote opcional (caso warning parcial) + CTA opcional (caso sin contrato).
 *
 * Diseñado para reuso entre /tag-quality/overview (variant='overview', cifra 24px
 * semibold) y /tag-quality/contract (variant='contract', cifra 24px bold — refuerza
 * que /contract es el hogar del activo nuclear vía peso, no vía tamaño).
 *
 * Audit 2026-06-08: revertido text-3xl → text-2xl para alinear con la escala
 * de DESIGN.md (Headline = 24px) y respetar "La Regla del Display Implícito".
 * La jerarquía contract-vs-overview ahora se logra con `font-bold` vs
 * `font-semibold`, peso en vez de tamaño.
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
  const primaryWeight = variant === 'contract' ? 'font-bold' : 'font-semibold';

  return (
    <Card className="px-6">
      <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {eyebrow}
      </div>
      <div className={`mt-2 text-2xl ${primaryWeight} tabular-nums`}>{primaryValue}</div>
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
