import Link from 'next/link';

interface Props {
  warnings: Array<{ key: string; reason: 'no-values' }>;
  /** Wave 2: magnitud en $ por warning key. Si no viene o vale 0, copy alterno
   *  "sin presencia detectada este mes". */
  magnitudes?: Record<string, number>;
  /** Wave 2: moneda para formatear magnitudes. Default 'USD'. */
  currency?: string;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function ContractWarningBanner({ warnings, magnitudes, currency = 'USD' }: Props) {
  if (warnings.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950/30">
      <div className="font-medium text-amber-900 dark:text-amber-100">
        Contrato con defectos detectados
      </div>
      <ul className="mt-2 space-y-1 text-amber-900 dark:text-amber-100">
        {warnings.map((w) => {
          const mag = magnitudes?.[w.key] ?? 0;
          return (
            <li key={w.key}>
              {mag > 0 ? (
                <>
                  <code className="font-mono">{w.key}</code> sin valores aprobados — bloquea medir
                  gobierno sobre <strong>{fmtCurrency(mag, currency)}</strong> del mes en{' '}
                  <code className="font-mono">{w.key}</code>.
                </>
              ) : (
                <>
                  Bloquea medir gobierno en <code className="font-mono">{w.key}</code> — sin
                  presencia detectada este mes.
                </>
              )}
            </li>
          );
        })}
      </ul>
      <Link
        href="/tag-quality/contract/edit"
        className="text-primary mt-3 inline-block text-xs underline-offset-4 hover:underline"
      >
        Reabrir contrato →
      </Link>
    </div>
  );
}
