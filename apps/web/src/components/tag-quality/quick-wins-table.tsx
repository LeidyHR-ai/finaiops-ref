import { Card } from '@/components/ui/card';

interface Row {
  ServiceCategory: string;
  cost_total: number;
  cost_missing: number;
}

interface Props {
  rows: Row[];
  currency?: string;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function QuickWinsTable({ rows, currency = 'USD' }: Props) {
  return (
    <Card className="ring-foreground/10 p-4 ring-1">
      <h3 className="text-sm font-medium">
        Categorías para mejorar — top 5 sin las keys requeridas
      </h3>
      <p className="text-muted-foreground mt-1 text-xs">
        Top 5 categorías Azure con más costo sin las keys requeridas del contrato.
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground mt-3 text-sm">
          Sin categorías por debajo del estándar. Cobertura completa este mes.
        </p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-foreground/10 text-muted-foreground border-b text-xs tracking-wide uppercase">
              <th className="py-2 text-left font-medium">Categoría</th>
              <th className="py-2 text-right font-medium">$ Mes</th>
              <th className="py-2 text-right font-medium">$ Desbloqueable</th>
              <th className="text-muted-foreground py-2 text-right font-medium">
                % sin requeridas
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const pct = r.cost_total === 0 ? 0 : (r.cost_missing / r.cost_total) * 100;
              return (
                <tr key={r.ServiceCategory} className="border-foreground/10 border-b">
                  <td className="py-2">{r.ServiceCategory}</td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {fmtCurrency(r.cost_total, currency)}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {fmtCurrency(r.cost_missing, currency)}
                  </td>
                  <td className="text-muted-foreground py-2 text-right font-mono tabular-nums">
                    {pct.toFixed(0)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}
