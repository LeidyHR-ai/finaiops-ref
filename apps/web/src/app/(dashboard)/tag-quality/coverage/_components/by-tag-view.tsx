import type { MetricsByKey } from '@/server/services/tag-quality-metrics';
import { CoverageKeyDropdown } from '@/components/tag-quality/coverage-key-dropdown';

export interface NonContractMetric {
  key: string;
  cobertura: number;
  costMonth: number;
}

interface Props {
  byKey: MetricsByKey[];
  contractKeyNames: string[];
  selectedKey: string | null;
  currency: string;
  // Cuando selectedKey NO está en contractKeyNames y se eligió igual en el dropdown,
  // la página pasa esta data alternativa con cobertura+$ (sin calidad).
  nonContractMetric: NonContractMetric | null;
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

export function ByTagView({
  byKey,
  contractKeyNames,
  selectedKey,
  currency,
  nonContractMetric,
}: Props) {
  const contractFound = selectedKey ? byKey.find((k) => k.key === selectedKey) : null;
  const showNonContract = !!(selectedKey && !contractFound && nonContractMetric);

  return (
    <div className="space-y-4">
      <CoverageKeyDropdown contractKeys={contractKeyNames} />
      {!selectedKey && (
        <p className="text-muted-foreground text-sm">
          Elegí una key del dropdown para ver detalle.
        </p>
      )}
      {contractFound && <ContractCard m={contractFound} currency={currency} />}
      {showNonContract && nonContractMetric && (
        <NonContractCard m={nonContractMetric} currency={currency} />
      )}
    </div>
  );
}

function ContractCard({ m, currency }: { m: MetricsByKey; currency: string }) {
  return (
    <div className="rounded-xl border p-4">
      <h3 className="font-mono text-base">{m.key}</h3>
      <div className="text-muted-foreground mt-1 text-xs">
        {m.isRequired ? 'Requerida en contrato' : 'Opcional en contrato'} ·{' '}
        {fmtCurrency(m.costMonth, currency)} este mes con value no vacío
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(m.cobertura)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Calidad</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">
            {m.isRequired ? (
              fmtPct(m.calidad)
            ) : (
              <span className="text-muted-foreground text-sm italic">n/a</span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function NonContractCard({ m, currency }: { m: NonContractMetric; currency: string }) {
  return (
    <div className="rounded-xl border p-4">
      <h3 className="font-mono text-base">{m.key}</h3>
      <div className="text-muted-foreground mt-1 text-xs">
        No canónica · firmá si querés medir calidad ·{' '}
        {fmtCurrency(m.costMonth, currency)} este mes con value no vacío
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(m.cobertura)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Calidad</dt>
          <dd className="mt-1 flex flex-col">
            <span className="text-muted-foreground text-base italic">no aplica</span>
            <span className="text-muted-foreground text-xs">sin contrato</span>
          </dd>
        </div>
      </dl>
    </div>
  );
}
