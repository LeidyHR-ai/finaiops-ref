/**
 * Sprint 2 primitive — patrón canónico de cobertura en dólares.
 *
 * Renderiza:
 *  [label uppercase muted opcional]
 *  $X cubierto             ← cifra primaria semibold tabular-nums
 *  $Y sin cubrir · Z%       ← sub-line muted (cifra secundaria + %)
 *  [helpText italic muted opcional]
 *
 * Centraliza el patrón "$ cubierto · $ sin cubrir · %" que se repite en
 * /overview HeroStrip (Wave 2), /coverage Explorer pill grande (M15), y
 * cards de detalle por etiqueta ContractCard/NonContractCard (M16).
 *
 * Reglas DESIGN.md cumplidas:
 *  - tabular-nums en cifras (Regla del Cifrado Tabular)
 *  - foreground en $ primario, muted-foreground en secundario + %
 *  - Sin shadow, sin gradient, sin glass (anti-ref #4)
 *  - El componente NO trae Card propia — quien lo embeba decide container
 *
 * No es un "tile" de bento. Está pensado para vivir DENTRO de Cards o
 * inline en composiciones más grandes (anti-ref #1 evitada).
 */

interface CoverageNumberProps {
  /** $ bajo gobierno o $ con tag presente. Cifra primaria. */
  covered: number;
  /** $ que escapa al gobierno o $ sin tag presente. Cifra secundaria. */
  notCovered: number;
  /** Porcentaje 0-100 (no 0-1). Si null, se muestra "—". */
  pct: number | null;
  currency: string;
  /** Tamaño de la cifra primaria. Mapeado a la escala DESIGN.md (audit 2026-06-08).
   *  - 'xl' = pill grande (text-2xl / Headline, equivalente a HeroStrip)
   *  - 'lg' = cards de detalle (text-base / Title, secundaria de surface)
   *  - 'md' = inline / footer (text-sm / Body, para densidad alta) */
  size?: 'xl' | 'lg' | 'md';
  /** Eyebrow uppercase muted. Convención: TÍTULO EN MAYÚSCULAS. */
  label?: string;
  /** Footnote italic muted. Para contexto de cómputo (ej. "promedio simple"). */
  helpText?: string;
}

const PRIMARY_SIZE: Record<NonNullable<CoverageNumberProps['size']>, string> = {
  xl: 'text-2xl',
  lg: 'text-base',
  md: 'text-sm',
};

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function CoverageNumber({
  covered,
  notCovered,
  pct,
  currency,
  size = 'lg',
  label,
  helpText,
}: CoverageNumberProps) {
  const primarySize = PRIMARY_SIZE[size];
  const pctText = pct === null ? '—' : `${Math.round(pct)}%`;

  return (
    <div>
      {label && (
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {label}
        </div>
      )}
      <div
        className={`${primarySize} ${label ? 'mt-2' : ''} font-semibold tabular-nums`}
        data-slot="coverage-number-primary"
      >
        {fmtCurrency(covered, currency)}
      </div>
      <div className="text-muted-foreground mt-2 text-sm">
        {fmtCurrency(notCovered, currency)} sin cubrir · {pctText}
      </div>
      {helpText && <div className="text-muted-foreground mt-2 text-xs italic">{helpText}</div>}
    </div>
  );
}
