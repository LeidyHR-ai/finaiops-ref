import { redirect } from 'next/navigation';
import Link from 'next/link';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { runQuickWins } from '@/lib/fabric/queries/tag-quick-wins';
import { getActiveContract } from '@/server/services/tag-contract';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import {
  firstOfMonth,
  firstOfNextMonthInTenantTz,
  todayInTenantTz,
  lastDayOfMonthInTenantTz,
  dateLit,
} from '@/lib/util/sql-dates';
import { HeroStrip } from '@/components/tag-quality/hero-strip';
import { CoverageLevelChip } from '@/components/tag-quality/coverage-level-chip';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { QuickWinsTable } from '@/components/tag-quality/quick-wins-table';
import { DataFreshnessBadge } from '@/components/layout/data-freshness-badge';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

const fmtDateShort = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });

export default async function TagQualityOverviewPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  const tenantId = getSessionTenantId(session);
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  // Filtro de subs canónico (multi-select del PageControlBar). Vacío = todas.
  const subAccountIds = filters.subs.length > 0 ? filters.subs : undefined;

  const [metrics, contract, rawSubs] = await Promise.all([
    getTagQualityMetrics(tenantId, { subAccountIds }),
    getActiveContract(tenantId),
    listSubAccounts(),
  ]);

  const hasContract = (contract?.keys.length ?? 0) > 0;
  const requiredKeys = (contract?.keys ?? []).filter((k) => k.isRequired).map((k) => k.name);
  const quickWins = await runQuickWins({
    requiredKeys,
    monthStartISO: dateLit(firstOfMonth()),
    monthEndISO: dateLit(firstOfNextMonthInTenantTz()),
  });

  const currency = filters.cur || 'USD';
  // Eyebrow muestra nombre de sub solo cuando hay exactamente 1 seleccionada
  // (mismo patrón que overview/explorer/trends). Multi-select → "N subs".
  const subName =
    subAccountIds && subAccountIds.length === 1
      ? (rawSubs.find((s) => s.sub_account_id === subAccountIds[0])?.sub_account_name ?? null)
      : subAccountIds && subAccountIds.length > 1
        ? `${subAccountIds.length} subs`
        : null;

  // Día N de M del mes vigente, en zona horaria del tenant.
  const today = todayInTenantTz();
  const lastDay = lastDayOfMonthInTenantTz();
  const dayN = today.getUTCDate();
  const dayM = lastDay.getUTCDate();
  const freshnessText = `Mes vigente — día ${dayN} de ${dayM}, datos parciales`;

  // Cifras de gobernanza
  const gov = metrics.governance;
  const pct = gov.total === 0 ? 0 : Math.round((gov.governed / gov.total) * 100);
  // Si no hay $ del mes, no mostramos chip — 0% sin denominador no significa
  // "mal cubierto", significa "no hay nada para cubrir".
  const showCoverageChip = gov.total > 0;
  const excluded = gov.excludedRequiredKeys;
  const footnote =
    excluded.length > 0
      ? `✱ excluyendo ${excluded.join(', ')} (defecto detectado abajo)`
      : undefined;

  const eyebrowBase = hasContract ? 'BAJO GOBIERNO ESTE MES' : 'SIN CONTRATO FIRMADO';
  const eyebrow = subName ? `${eyebrowBase} — ${subName}` : eyebrowBase;

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-end justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Resumen</h1>
          <DataFreshnessBadge text={freshnessText} />
        </div>
      </header>

      {hasContract && contract ? (
        <HeroStrip
          variant="overview"
          eyebrow={eyebrow}
          primaryValue={fmtCurrency(gov.governed, currency)}
          subLine={
            <>
              {showCoverageChip && (
                <>
                  <CoverageLevelChip pct={pct} />
                  {' · '}
                </>
              )}
              {pct}% de {fmtCurrency(gov.total, currency)} · Contrato v{contract.version} anclado
              desde {fmtDateShort.format(contract.signedAt)}
            </>
          }
          secondaryLine={
            <Link href="#quick-wins" className="text-primary underline-offset-4 hover:underline">
              {fmtCurrency(gov.escaping, currency)} escapan al gobierno → ver desglose abajo
            </Link>
          }
          footnote={footnote}
        />
      ) : (
        <HeroStrip
          variant="overview"
          eyebrow={eyebrow}
          primaryValue={fmtCurrency(gov.total, currency)}
          subLine={
            <>
              del mes escapan al gobierno · Sin contrato, ninguna categoría es medible por unit
              cost.
            </>
          }
          cta={{ label: 'Firmar contrato →', href: '/tag-quality/contract/edit' }}
        />
      )}

      <ContractWarningBanner
        warnings={metrics.warnings}
        magnitudes={metrics.warningMagnitudes}
        currency={currency}
      />

      <div id="quick-wins">
        <QuickWinsTable rows={quickWins} currency={currency} />
      </div>

      <div>
        <Link
          href="/tag-quality/coverage"
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          Explorar cobertura por tag →
        </Link>
      </div>
    </div>
  );
}
