import { Card } from '@/components/ui/card';

interface Props {
  /** Preservado en el shape pero IGNORADO por la UI hasta Plan 2.7. */
  calidad?: number | null;
  cobertura: number | null;
  /** Cuando no hay contrato firmado, la pill Cobertura muestra "sin contrato" como nudge. */
  hasContract: boolean;
}

function fmtPct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function QualityCoveragePills({ cobertura, hasContract }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card className="ring-foreground/10 p-4 ring-1">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Calidad
        </div>
        <div className="mt-2 text-xl font-medium tabular-nums">
          <span className="text-muted-foreground italic" title="Disponible en próxima entrega">
            Próximamente
          </span>
        </div>
        <div className="text-muted-foreground mt-1 text-xs">
          Dispersión ortográfica de keys — pendiente
        </div>
      </Card>
      <Card className="ring-foreground/10 p-4 ring-1">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Cobertura
        </div>
        <div className="mt-2 text-2xl font-semibold tabular-nums">
          {cobertura === null ? (
            <span
              className="text-muted-foreground text-base italic"
              title={
                hasContract
                  ? 'El contrato no tiene keys requeridas con values usables.'
                  : 'Firme el contrato para medir Cobertura.'
              }
            >
              —
            </span>
          ) : (
            fmtPct(cobertura)
          )}
        </div>
        <div className="text-muted-foreground mt-1 text-xs">
          {hasContract ? 'Promedio simple sobre keys requeridas' : 'Sin contrato firmado'}
        </div>
      </Card>
    </div>
  );
}
