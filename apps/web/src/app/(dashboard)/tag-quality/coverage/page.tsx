import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { getActiveContract } from '@/server/services/tag-contract';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { SubFilterBar } from '@/components/tag-quality/sub-filter-bar';
import { ByTagView, type NonContractMetric } from './_components/by-tag-view';
import { CoverageViewToggle } from './_components/coverage-view-toggle';
import { EvolutionView } from './_components/evolution-view';
import { firstOfMonth, dateLit } from '@/lib/util/sql-dates';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { getSingleKeyCoverage } from '@/lib/fabric/queries/tag-coverage';
import { resolveSelectedKey } from '@/lib/tag-quality/resolve-selected-key';
import { getCoverageEvolution } from '@/server/services/tag-quality-evolution';
import type { Granularity, Range } from '@/lib/tag-quality/period-buckets';
import type { Mode } from '@/server/services/tag-quality-evolution';
import Link from 'next/link';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickStr(v: string | string[] | undefined): string | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

const GRANULARITIES: Granularity[] = ['day', 'week', 'month', 'year'];
const RANGES: Range[] = ['1m', '3m', '6m', '12m', 'all'];
const MODES: Mode[] = ['agg', 'per-sub'];

function pickEnum<T extends string>(
  v: string | string[] | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  const s = pickStr(v);
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : fallback;
}

export default async function TagQualityCoveragePage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  const tenantId = getSessionTenantId(session);
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const subFilter = pickStr(sp.sub);
  const view = pickStr(sp.view) === 'evolution' ? 'evolution' : 'explorer';
  // El SubFilterBar se oculta cuando vista=evolution + modo=per-sub porque
  // cada sub ya es su propia serie en el gráfico — el filtro de sub global
  // es redundante en ese contexto y desvía al usuario.
  const evolutionMode = pickEnum<Mode>(sp.mode, MODES, 'agg');
  const showSubFilter = !(view === 'evolution' && evolutionMode === 'per-sub');

  const [metrics, contract, rawSubs] = await Promise.all([
    getTagQualityMetrics(tenantId, { subAccountId: subFilter ?? undefined }),
    getActiveContract(tenantId),
    listSubAccounts(),
  ]);

  const contractKeyNames = contract?.keys.map((k) => k.name) ?? [];
  const hasContract = contractKeyNames.length > 0;
  const currency = filters.cur || 'USD';

  // Las keys que entran al promedio simple del contrato:
  // las requeridas que el motor de Plan 2.6 marcó como usables (es decir,
  // las que aparecen en metrics.byKey con cobertura no-null y vienen del contrato).
  const contractRequiredKeys = (contract?.keys ?? [])
    .filter((k) => k.isRequired)
    .map((k) => k.name)
    .filter((k) => metrics.byKey.some((bk) => bk.key === k && bk.cobertura !== null));

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-end justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Cobertura</h1>
          {showSubFilter && (
            <SubFilterBar
              subs={rawSubs.map((r) => ({
                subAccountId: r.sub_account_id,
                subAccountName: r.sub_account_name,
              }))}
            />
          )}
        </div>
        <p className="text-muted-foreground mt-1 text-sm">
          {view === 'evolution'
            ? 'Cómo evoluciona la cobertura en el tiempo.'
            : hasContract
              ? 'Explore la cobertura del contrato y vea el detalle por etiqueta.'
              : 'Explore qué porcentaje del costo tiene cada etiqueta.'}
        </p>
      </header>

      <CoverageViewToggle current={view} />

      {!hasContract && view === 'explorer' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900/40 dark:bg-amber-950/30">
          <p className="font-medium">Firme el contrato para habilitar métricas estratégicas.</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Por ahora se muestra cobertura por la etiqueta con más costo detectada en los datos
            del tenant. Es un proxy exploratorio.{' '}
            <Link
              href="/tag-quality/contract/edit"
              className="text-primary underline-offset-4 hover:underline"
            >
              Firmar contrato →
            </Link>
          </p>
        </div>
      )}

      {!hasContract && view === 'evolution' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900/40 dark:bg-amber-950/30">
          <p className="font-medium">Firme el contrato para medir la evolución del contrato.</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Mientras tanto, se muestra la evolución de la etiqueta con más costo:{' '}
            <span className="font-mono">{metrics.defaultExplorerKey ?? '—'}</span>.{' '}
            <Link
              href="/tag-quality/contract/edit"
              className="text-primary underline-offset-4 hover:underline"
            >
              Firmar contrato →
            </Link>
          </p>
        </div>
      )}

      <ContractWarningBanner warnings={metrics.warnings} />

      {view === 'evolution' ? (
        <EvolutionEntry
          tenantId={tenantId}
          sp={sp}
          contractKeyNames={contractKeyNames}
          contractRequiredKeys={contractRequiredKeys}
          hasContract={hasContract}
          defaultExplorerKey={metrics.defaultExplorerKey}
          subFilter={subFilter}
        />
      ) : (
        <ExplorerEntry
          metrics={metrics}
          contractKeyNames={contractKeyNames}
          currency={currency}
          hasContract={hasContract}
          sp={sp}
          subFilter={subFilter}
        />
      )}
    </div>
  );
}

async function EvolutionEntry({
  tenantId,
  sp,
  contractKeyNames,
  contractRequiredKeys,
  hasContract,
  defaultExplorerKey,
  subFilter,
}: {
  tenantId: string;
  sp: Record<string, string | string[] | undefined>;
  contractKeyNames: string[];
  contractRequiredKeys: string[];
  hasContract: boolean;
  defaultExplorerKey: string | null;
  subFilter: string | null;
}) {
  const granularity = pickEnum<Granularity>(sp.gran, GRANULARITIES, 'month');
  const range = pickEnum<Range>(sp.range, RANGES, '6m');
  const mode = pickEnum<Mode>(sp.mode, MODES, 'agg');
  const urlKey = pickStr(sp.key);
  const selectedKey = resolveSelectedKey({
    urlKey,
    hasContract,
    defaultExplorerKey,
  });

  const subFilterIgnored = mode === 'per-sub' && subFilter !== null;

  const result = await getCoverageEvolution({
    tenantId,
    granularity,
    range,
    selectedKey,
    mode,
    subAccountId: mode === 'agg' ? (subFilter ?? undefined) : undefined,
    contractRequiredKeys,
    hasContract,
  });

  return (
    <EvolutionView
      result={result}
      contractKeyNames={contractKeyNames}
      hasContract={hasContract}
      defaultExplorerKey={defaultExplorerKey}
      subFilterIgnored={subFilterIgnored}
    />
  );
}

async function ExplorerEntry({
  metrics,
  contractKeyNames,
  currency,
  hasContract,
  sp,
  subFilter,
}: {
  metrics: Awaited<ReturnType<typeof getTagQualityMetrics>>;
  contractKeyNames: string[];
  currency: string;
  hasContract: boolean;
  sp: Record<string, string | string[] | undefined>;
  subFilter: string | null;
}) {
  const urlKey = pickStr(sp.key);
  const selectedKey = resolveSelectedKey({
    urlKey,
    hasContract,
    defaultExplorerKey: metrics.defaultExplorerKey,
  });

  let nonContractMetric: NonContractMetric | null = null;
  if (selectedKey && !contractKeyNames.includes(selectedKey)) {
    try {
      const single = await getSingleKeyCoverage({
        keyName: selectedKey,
        monthStartISO: dateLit(firstOfMonth()),
        subAccountId: subFilter ?? undefined,
      });
      nonContractMetric = { key: selectedKey, ...single };
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      const isValidationError =
        msg.includes('Unsafe tag key for SQL interpolation') ||
        msg.includes('monthStartISO debe ser YYYY-MM-DD');
      if (!isValidationError) throw e;
      nonContractMetric = null;
    }
  }

  return (
    <ByTagView
      byKey={metrics.byKey}
      contractKeyNames={contractKeyNames}
      selectedKey={selectedKey}
      currency={currency}
      nonContractMetric={nonContractMetric}
      governance={metrics.governance}
      hasContract={hasContract}
      defaultExplorerKey={metrics.defaultExplorerKey}
    />
  );
}
