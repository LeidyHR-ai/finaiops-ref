import { ClockIcon } from 'lucide-react';

const DEFAULT_TEXT = 'Datos al cierre del día anterior (D-1) · refresh diario 6:00 AM Colombia';

interface Props {
  /** Copy a mostrar. Default = mensaje de freshness diario del pipeline. Wave 2
   *  habilitó el override para que /tag-quality/overview pueda mostrar contexto
   *  de mes-vigente ("Mes vigente — día N de M, datos parciales"). */
  text?: string;
}

/**
 * Surface de honestidad de datos (Principle 3 de PRODUCT.md): comunica el
 * schedule real del pipeline para que el usuario sepa qué tan fresca está
 * la data antes de tomar decisiones. Texto default basado en el schedule
 * documentado en STATE.md (doble trigger orchestrator: 06:00 + 10:00 UTC).
 *
 * Override `text` para contextos task-específicos (ej. MTD).
 */
export function DataFreshnessBadge({ text = DEFAULT_TEXT }: Props = {}) {
  return (
    <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <ClockIcon className="size-3.5 shrink-0" />
      <span>{text}</span>
    </div>
  );
}
