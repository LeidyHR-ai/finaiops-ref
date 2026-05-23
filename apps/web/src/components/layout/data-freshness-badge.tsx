import { ClockIcon } from 'lucide-react';

/**
 * Surface de honestidad de datos (Principle 3 de PRODUCT.md): comunica el
 * schedule real del pipeline para que el usuario sepa qué tan fresca está
 * la data antes de tomar decisiones. Texto estático — basado en el schedule
 * documentado en STATE.md (doble trigger orchestrator: 06:00 + 10:00 UTC).
 *
 * Versión futura podría leer dinámicamente MAX(charge_period_start) desde
 * silver para mostrar "última actualización: hace X min" — ver scope completo
 * en el critique snapshot de /overview.
 */
export function DataFreshnessBadge() {
  return (
    <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <ClockIcon className="size-3.5 shrink-0" />
      <span>Datos al cierre del día anterior (D-1) · refresh diario 6:00 AM Colombia</span>
    </div>
  );
}
