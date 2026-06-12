'use client';

import { getCoverageTier } from '@/lib/tag-quality/coverage-tier';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';

/**
 * Chip de tier de cobertura para el Resumen de Tag Quality.
 *
 * Muestra una de 5 labels ("Cobertura inicial" .. "Cobertura integral")
 * coloreada según el tier. Hover/focus revela la rúbrica completa de
 * cortes — sirve al CFO/eng-leader sin recargar el chip mismo.
 *
 * Cliente porque el Tooltip de @base-ui requiere serialización de
 * portal/positioner que no se hace en server. El TooltipProvider
 * vive en app/layout.tsx.
 */
interface CoverageLevelChipProps {
  /** Porcentaje 0-100. Si está fuera de rango se clampea adentro de la función. */
  pct: number;
}

export function CoverageLevelChip({ pct }: CoverageLevelChipProps) {
  const tier = getCoverageTier(pct);

  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        aria-label={`${tier.label}. Ver rúbrica de cortes.`}
        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ${tier.className}`}
      >
        {tier.label}
      </TooltipTrigger>
      <TooltipContent className="max-w-xs leading-snug">
        <div className="font-medium">Cortes de cobertura</div>
        <ul className="mt-1 space-y-0.5 text-xs">
          <li>&lt;50% · inicial</li>
          <li>50–64% · limitada</li>
          <li>65–84% · intermedia</li>
          <li>85–97% · consistente</li>
          <li>≥98% · integral</li>
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
