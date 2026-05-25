'use client';

import type { ReactNode } from 'react';
import { InfoIcon } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';

/**
 * Hint icon + tooltip para explicar un concepto inline. Se usa cuando una
 * label técnica (KPI, columna de tabla, control) necesita contexto que el
 * label solo no transmite — típicamente para servir al perfil CFO/Lucía
 * sin agregar narrativa permanente que estorbe al power user.
 *
 * Compone Tooltip de @base-ui (vía components/ui/tooltip). El
 * TooltipProvider vive en layout.tsx root.
 */
interface HelpHintProps {
  /** Texto explicativo. Mantener ≤2 frases para que sea scaneable. */
  children: ReactNode;
  /** Label de a11y; describe qué concepto se está explicando. */
  ariaLabel?: string;
}

export function HelpHint({ children, ariaLabel = 'Más información' }: HelpHintProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        aria-label={ariaLabel}
        // stopPropagation evita que el click del InfoIcon dispare la navegación
        // del <Link> parent cuando HelpHint vive dentro de un KpiTile clickeable.
        // El tooltip se sigue toggleando porque base-ui maneja su propio evento.
        onClick={(e) => e.stopPropagation()}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex items-center justify-center rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
      >
        <InfoIcon className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-xs leading-snug">{children}</TooltipContent>
    </Tooltip>
  );
}
