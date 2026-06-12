/**
 * Mapeo de % de cobertura → tier de madurez Allocation.
 *
 * Los cortes son conservadores respecto a la spec FinOps Foundation
 * (FF publica Walk≥80% / Run≥90%; aquí usamos 5 tiers más estrictos
 * para reflejar la realidad operativa: el primer 50% es allocation
 * automático por hierarchy, 50→85 es el trabajo real de tagging,
 * >98% es excepcional).
 *
 * Las analogías internas arrastrándose/gateando/caminando/corriendo/volando
 * NO aparecen en el UI — solo las labels corporativas.
 */
export interface CoverageTier {
  label: string;
  className: string;
}

export function getCoverageTier(pct: number): CoverageTier {
  if (pct < 50) {
    return {
      label: 'Cobertura inicial',
      className: 'bg-red-100 text-red-900 dark:bg-red-950/50 dark:text-red-100',
    };
  }
  if (pct < 65) {
    return {
      label: 'Cobertura limitada',
      className: 'bg-red-50 text-red-900 dark:bg-red-950/30 dark:text-red-100',
    };
  }
  if (pct < 85) {
    return {
      label: 'Cobertura intermedia',
      className: 'bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100',
    };
  }
  if (pct < 98) {
    return {
      label: 'Cobertura consistente',
      className: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100',
    };
  }
  return {
    label: 'Cobertura integral',
    className:
      'bg-emerald-50 text-emerald-900 font-semibold dark:bg-emerald-950/30 dark:text-emerald-100',
  };
}
