import type { MetricsByKey } from '@/server/services/tag-quality-metrics';

interface Props {
  byKey: MetricsByKey[];
  currency: string;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

function Bar({ value, tone }: { value: number | null; tone: 'cobertura' | 'calidad' }) {
  if (value === null) return <span className="text-muted-foreground text-xs italic">n/a</span>;
  const pct = Math.round(value * 100);
  // tone 'cobertura' uses primary (brand teal in light, cyan in dark)
  // tone 'calidad' uses the brand-cyan token for visual separation
  const fill = tone === 'cobertura' ? 'bg-primary' : 'bg-brand-cyan';
  return (
    <div className="flex items-center gap-2">
      <div className="bg-foreground/10 h-1.5 w-[110px] overflow-hidden rounded-full">
        <div className={`${fill} h-1.5`} style={{ width: `${pct}%` }} />
      </div>
      <span className="font-mono text-sm tabular-nums">{pct}%</span>
    </div>
  );
}

export function MatrixView({ byKey, currency }: Props) {
  if (byKey.length === 0) {
    return (
      <div className="text-muted-foreground text-sm">
        El contrato no tiene keys declaradas. Firmalo en{' '}
        <a
          href="/tag-quality/contract/edit"
          className="text-primary underline-offset-4 hover:underline"
        >
          /tag-quality/contract/edit
        </a>
        .
      </div>
    );
  }
  return (
    <div className="rounded-xl border p-4">
      <h3 className="text-sm font-medium">Matriz del contrato</h3>
      <p className="text-muted-foreground mt-1 text-xs">
        Todas las keys del contrato en paralelo. <code className="font-mono">$ Mes</code> es el
        costo con esa key presente y value no vacío.
      </p>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="border-foreground/10 text-muted-foreground border-b text-xs uppercase tracking-wide">
            <th className="py-2 text-left font-medium">Key</th>
            <th className="py-2 text-left font-medium">Cobertura</th>
            <th className="py-2 text-left font-medium">Calidad</th>
            <th className="py-2 text-right font-medium">$ Mes</th>
          </tr>
        </thead>
        <tbody>
          {byKey.map((k) => (
            <tr key={k.key} className="border-foreground/10 border-b">
              <td className="py-3">
                <span className="font-medium">{k.key}</span>
                {k.isRequired && (
                  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                    REQ
                  </span>
                )}
                {k.isRequired && !k.hasValues && (
                  <span
                    title="Tratada como values libres por contrato sin values declarados — reabrí el contrato."
                    className="ml-1"
                  >
                    ⚠
                  </span>
                )}
              </td>
              <td className="py-3">
                <Bar value={k.cobertura} tone="cobertura" />
              </td>
              <td className="py-3">
                {k.isRequired ? (
                  <Bar value={k.calidad} tone="calidad" />
                ) : (
                  <span className="text-muted-foreground text-xs italic">no requerida</span>
                )}
              </td>
              <td className="py-3 text-right font-mono tabular-nums">
                {fmtCurrency(k.costMonth, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
