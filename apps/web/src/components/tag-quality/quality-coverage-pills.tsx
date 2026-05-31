import { Card } from '@/components/ui/card';

interface Props {
  calidad: number | null;
  cobertura: number;
}

function fmtPct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function QualityCoveragePills({ calidad, cobertura }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card className="ring-foreground/10 p-4 ring-1">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Calidad
        </div>
        <div className="mt-2 text-2xl font-semibold tabular-nums">
          {calidad === null ? (
            <span title="Sin datos para calcular (0% de cobertura)">—</span>
          ) : (
            fmtPct(calidad)
          )}
        </div>
        <div className="text-muted-foreground mt-1 text-xs">de costo con tag canónica</div>
      </Card>
      <Card className="ring-foreground/10 p-4 ring-1">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Cobertura
        </div>
        <div className="mt-2 text-2xl font-semibold tabular-nums">{fmtPct(cobertura)}</div>
        <div className="text-muted-foreground mt-1 text-xs">de costo con keys requeridas</div>
      </Card>
    </div>
  );
}
