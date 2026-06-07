import Link from 'next/link';
import type {
  MetricsByKey,
  GovernanceTotals,
} from '@/server/services/tag-quality-metrics';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { CoverageKeyDropdown } from '@/components/tag-quality/coverage-key-dropdown';
import { CoverageNumber } from '@/components/tag-quality/coverage-number';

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
  /** Wave 2: gobernanza del tenant ya filtrada por sub (si aplica). Sprint 2 la
   *  consume para mostrar $ cubierto / $ sin cubrir en la pill grande y para
   *  computar "$ que escaparía si se anclara" en NonContractCard. */
  governance: GovernanceTotals;
  hasContract: boolean;
  defaultExplorerKey: string | null;
}

export function ByTagView({
  byKey,
  contractKeyNames,
  selectedKey,
  currency,
  nonContractMetric,
  governance,
  hasContract,
  defaultExplorerKey,
}: Props) {
  const contractFound = selectedKey ? byKey.find((k) => k.key === selectedKey) : null;
  const showNonContract = !!(selectedKey && !contractFound && nonContractMetric);
  // Sprint 6 (B2): edge case — la URL trae `?key=foo` con una etiqueta que no
  // está en el contrato vigente NI en el catálogo de detectadas del mes
  // (getSingleKeyCoverage falló validación → nonContractMetric = null). Antes
  // el detalle quedaba mudo; ahora el orphan-state lo explica.
  const isOrphanKey = !!(selectedKey && !contractFound && !nonContractMetric);
  // Sin contrato y orphan: la pill no tiene etiqueta resolvible — ocultarla
  // evita gritar "0 cubierto / 0 sin cubrir" como si no hubiera gasto. Con
  // contrato la pill ya muestra el agregado del contrato (ignora selectedKey),
  // así que sigue válida.
  const showPill = hasContract || !!(selectedKey && (contractFound || nonContractMetric));

  // Pill grande:
  // - Con contrato: SIEMPRE el agregado del contrato (gobernance), ignora selectedKey.
  //   El detalle por etiqueta se ve abajo, no reemplaza la pill (hotfix 2.7.1 + Wave 2).
  // - Sin contrato: la etiqueta explorada (contractFound o nonContractMetric) es lo
  //   único que tiene sentido — no hay agregado.
  const pillLabel = hasContract
    ? 'Cobertura del contrato'
    : selectedKey
      ? `Cobertura de la etiqueta ${selectedKey}`
      : 'Cobertura';

  const pillCovered = hasContract
    ? governance.governed
    : contractFound
      ? contractFound.costMonth
      : (nonContractMetric?.costMonth ?? 0);

  const pillNotCovered = hasContract
    ? governance.escaping
    : contractFound
      ? Math.max(0, governance.total - contractFound.costMonth)
      : nonContractMetric
        ? Math.max(0, governance.total - nonContractMetric.costMonth)
        : 0;

  const pillPct = hasContract
    ? governance.total === 0
      ? null
      : (governance.governed / governance.total) * 100
    : contractFound
      ? contractFound.cobertura * 100
      : nonContractMetric
        ? nonContractMetric.cobertura * 100
        : null;

  const pillHelp = hasContract
    ? 'Cifras del mes vigente bajo gobierno del contrato firmado.'
    : selectedKey
      ? `Si se ancla la etiqueta ${selectedKey} en el contrato, así quedaría la cobertura este mes.`
      : 'Seleccione una etiqueta para ver su cobertura.';

  return (
    <div className="space-y-4">
      {showPill && (
        <Card className="px-6">
          <CoverageNumber
            covered={pillCovered}
            notCovered={pillNotCovered}
            pct={pillPct}
            currency={currency}
            size="xl"
            label={pillLabel}
            helpText={pillHelp}
          />
        </Card>
      )}

      <div>
        <label
          htmlFor="coverage-key"
          className="text-muted-foreground mb-2 block text-xs font-medium tracking-wide uppercase"
        >
          Detalle por tag
        </label>
        <CoverageKeyDropdown
          contractKeys={contractKeyNames}
          defaultSelected={defaultExplorerKey ?? undefined}
        />
      </div>

      {isOrphanKey && (
        <Card className="px-4 py-6">
          <p className="text-sm font-medium">
            No tenemos datos para {selectedKey} este mes.
          </p>
          <p className="text-muted-foreground mt-1 text-xs">
            La etiqueta no aparece en el contrato vigente ni en el catálogo de etiquetas
            detectadas del mes. Verifique que el nombre esté bien escrito o seleccione otra de
            la lista desplegable.
          </p>
        </Card>
      )}
      {!selectedKey && (
        <p className="text-muted-foreground text-sm">
          Seleccione una etiqueta de la lista desplegable para ver detalle.
        </p>
      )}
      {contractFound && <ContractCard m={contractFound} currency={currency} />}
      {showNonContract && nonContractMetric && (
        <NonContractCard
          m={nonContractMetric}
          currency={currency}
          governance={governance}
          hasContract={hasContract}
        />
      )}
    </div>
  );
}

function ContractCard({ m, currency }: { m: MetricsByKey; currency: string }) {
  return (
    <Card className="px-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-mono text-base">{m.key}</h3>
        <span className="text-muted-foreground text-xs">
          {m.isRequired ? 'Requerida en contrato' : 'Opcional en contrato'}
        </span>
      </div>
      <div className="mt-3">
        <CoverageNumber
          covered={m.costMonth}
          notCovered={m.isRequired ? m.costNoPresent : 0}
          pct={m.cobertura * 100}
          currency={currency}
          size="lg"
          helpText={
            m.isRequired
              ? 'Cobertura por etiqueta: $ del mes con la etiqueta presente vs $ sin la etiqueta presente.'
              : 'Etiqueta opcional — no contabiliza contra el gobierno del contrato.'
          }
        />
      </div>
    </Card>
  );
}

function NonContractCard({
  m,
  currency,
  governance,
  hasContract,
}: {
  m: NonContractMetric;
  currency: string;
  governance: GovernanceTotals;
  hasContract: boolean;
}) {
  const notCovered = Math.max(0, governance.total - m.costMonth);
  return (
    <Card className="px-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-mono text-base">{m.key}</h3>
        <span className="text-muted-foreground text-xs">
          {hasContract ? 'No canónica · exploratoria' : 'Exploratoria'}
        </span>
      </div>
      <div className="mt-3">
        <CoverageNumber
          covered={m.costMonth}
          notCovered={notCovered}
          pct={m.cobertura * 100}
          currency={currency}
          size="lg"
          helpText={`Cobertura por etiqueta: $ con ${m.key} presente vs $ sin ${m.key}.`}
        />
      </div>
      {/* Sprint 2.5 (M17): CTA aparece SIEMPRE que (hasContract) AND (esta
          etiqueta es NonContract) AND (costMonth >= 1). Sin contrato firmado
          no se renderiza — el flujo es Firmar primero (A-M17-B). */}
      {hasContract && m.costMonth >= 1 && (
        <div className="mt-3">
          <Link
            href={`/tag-quality/contract/edit?prefill=${encodeURIComponent(m.key)}`}
            className={buttonVariants({ variant: 'default', size: 'sm' })}
          >
            Anclar como canónica en el contrato
          </Link>
        </div>
      )}
    </Card>
  );
}
