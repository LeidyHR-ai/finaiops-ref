import type { MetricsByKey } from '@/server/services/tag-quality-metrics';
import { CoverageKeyDropdown } from '@/components/tag-quality/coverage-key-dropdown';

interface Props {
  byKey: MetricsByKey[];
  contractKeyNames: string[];
  selectedKey: string | null;
  currency: string;
}

function fmtPct(n: number | null): string {
  if (n === null) return '—';
  return `${Math.round(n * 100)}%`;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function ByTagView({ byKey, contractKeyNames, selectedKey, currency }: Props) {
  const found = selectedKey ? byKey.find((k) => k.key === selectedKey) : null;
  return (
    <div className="space-y-4">
      <CoverageKeyDropdown contractKeys={contractKeyNames} />
      {!selectedKey && (
        <p className="text-muted-foreground text-sm">
          Elegí una key del dropdown para ver detalle.
        </p>
      )}
      {selectedKey && !found && (
        <p className="text-muted-foreground text-sm">
          La key <code>{selectedKey}</code> no está en el contrato actual. Sus métricas viven solo
          en el dropdown — firmala como canónica si querés verla aquí.
        </p>
      )}
      {found && (
        <div className="rounded-xl border p-4">
          <h3 className="font-mono text-base">{found.key}</h3>
          <div className="text-muted-foreground mt-1 text-xs">
            {found.isRequired ? 'Requerida en contrato' : 'Opcional en contrato'} ·{' '}
            {fmtCurrency(found.costMonth, currency)} este mes con value no vacío
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(found.cobertura)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs uppercase tracking-wide">Calidad</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {found.isRequired ? (
                  fmtPct(found.calidad)
                ) : (
                  <span className="text-muted-foreground text-sm italic">n/a</span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
