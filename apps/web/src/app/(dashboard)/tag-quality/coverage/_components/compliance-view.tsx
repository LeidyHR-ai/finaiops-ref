import type { TagQualityMetrics } from '@/server/services/tag-quality-metrics';

interface Props {
  metrics: TagQualityMetrics;
  currency: string;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function ComplianceView({ metrics, currency }: Props) {
  const required = metrics.byKey.filter((k) => k.isRequired);
  if (required.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        El contrato no marca ninguna key como requerida.
      </p>
    );
  }
  return (
    <div className="rounded-xl border p-4">
      <h3 className="text-sm font-medium">Compliance por key requerida</h3>
      <p className="text-muted-foreground mt-1 text-xs">
        Por cada key requerida: cuánto cumple ambas (canónico), cuánto sólo cobertura (presente
        pero no canónico), y cuánto falla cobertura.
      </p>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="border-foreground/10 text-muted-foreground border-b text-xs uppercase tracking-wide">
            <th className="py-2 text-left font-medium">Key</th>
            <th className="py-2 text-right font-medium">✓ Ambos</th>
            <th className="py-2 text-right font-medium">Solo cobertura</th>
            <th className="py-2 text-right font-medium">✗ Sin cobertura</th>
          </tr>
        </thead>
        <tbody>
          {required.map((k) => {
            const ambos = k.calidad === null ? 0 : k.calidad * k.costMonth;
            const onlyCov = k.costMonth - ambos;
            return (
              <tr key={k.key} className="border-foreground/10 border-b">
                <td className="py-3 font-medium">{k.key}</td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {fmtCurrency(ambos, currency)}
                </td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {fmtCurrency(onlyCov, currency)}
                </td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {fmtCurrency(k.costNoPresent, currency)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
