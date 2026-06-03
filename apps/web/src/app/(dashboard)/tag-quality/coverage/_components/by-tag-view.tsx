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
  nonContractMetric: NonContractMetric | null;
  coberturaContrato: number | null;
  hasContract: boolean;
  defaultExplorerKey: string | null;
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
  coberturaContrato,
  hasContract,
  defaultExplorerKey,
}: Props) {
  const contractFound = selectedKey ? byKey.find((k) => k.key === selectedKey) : null;
  const showNonContract = !!(selectedKey && !contractFound && nonContractMetric);

  // Pill grande: SIEMPRE muestra el agregado del contrato (cuando hay contrato).
  // El drill-down se ve en la card de abajo, no reemplaza esta pill. Versión
  // anterior reemplazaba la pill al seleccionar — confundía al usuario que
  // quería ver el agregado siempre disponible como ancla del contrato.
  // Cuando no hay contrato (estado exploratorio), la pill muestra la key
  // elegida (o la defaultExplorerKey por defecto) — ahí sí es la única
  // métrica que tiene sentido mostrar.
  const displayedCobertura: number | null = hasContract
    ? coberturaContrato
    : contractFound
      ? contractFound.cobertura
      : (nonContractMetric?.cobertura ?? null);

  const displayedLabel = hasContract
    ? 'Cobertura del contrato'
    : selectedKey
      ? `Cobertura de ${selectedKey}`
      : 'Cobertura';

  const displayedHelp = hasContract
    ? 'Promedio simple sobre las keys requeridas con values declarados.'
    : selectedKey
      ? `% del costo del mes con value no vacío en ${selectedKey}.`
      : 'Seleccione una key para ver su cobertura.';

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-6">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {displayedLabel}
        </div>
        <div className="mt-2 text-4xl font-semibold tabular-nums">
          {fmtPct(displayedCobertura)}
        </div>
        <div className="text-muted-foreground mt-2 text-xs">{displayedHelp}</div>
      </div>

      <div>
        <div className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
          Drill-down por tag
        </div>
        <CoverageKeyDropdown
          contractKeys={contractKeyNames}
          defaultSelected={defaultExplorerKey ?? undefined}
        />
      </div>

      {!selectedKey && (
        <p className="text-muted-foreground text-sm">
          Seleccione una key del dropdown para ver detalle.
        </p>
      )}
      {contractFound && <ContractCard m={contractFound} currency={currency} />}
      {showNonContract && nonContractMetric && (
        <NonContractCard m={nonContractMetric} currency={currency} hasContract={hasContract} />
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
      <dl className="mt-3 grid grid-cols-1 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura-key</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(m.cobertura)}</dd>
        </div>
      </dl>
    </div>
  );
}

function NonContractCard({
  m,
  currency,
  hasContract,
}: {
  m: NonContractMetric;
  currency: string;
  hasContract: boolean;
}) {
  return (
    <div className="rounded-xl border p-4">
      <h3 className="font-mono text-base">{m.key}</h3>
      <div className="text-muted-foreground mt-1 text-xs">
        {hasContract ? 'No canónica · ' : ''}
        {fmtCurrency(m.costMonth, currency)} este mes con value no vacío
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura-key</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(m.cobertura)}</dd>
        </div>
      </dl>
    </div>
  );
}
