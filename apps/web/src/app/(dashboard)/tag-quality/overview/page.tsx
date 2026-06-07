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
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { QuickWinsTable } from '@/components/tag-quality/quick-wins-table';
import { SubFilterBar } from '@/components/tag-quality/sub-filter-bar';
import { DataFreshnessBadge } from '@/components/layout/data-freshness-badge';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickStr(v: string | string[] | undefined): string | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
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
  const subId = pickStr(sp.sub);

  const [metrics, contract, rawSubs] = await Promise.all([
    getTagQualityMetrics(tenantId, { subAccountId: subId ?? undefined }),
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
  const subName = subId && rawSubs.find((s) => s.sub_account_id === subId)?.sub_account_name;

  // Día N de M del mes vigente, en zona horaria del tenant.
  const today = todayInTenantTz();
  const lastDay = lastDayOfMonthInTenantTz();
  const dayN = today.getUTCDate();
  const dayM = lastDay.getUTCDate();
  const freshnessText = `Mes vigente — día ${dayN} de ${dayM}, datos parciales`;

  // Cifras de gobernanza
  const gov = metrics.governance;
  const pct = gov.total === 0 ? 0 : Math.round((gov.governed / gov.total) * 100);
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
          <div className="flex items-end gap-4">
            <SubFilterBar
              subs={rawSubs.map((r) => ({
                subAccountId: r.sub_account_id,
                subAccountName: r.sub_account_name,
              }))}
            />
            <DataFreshnessBadge text={freshnessText} />
          </div>
        </div>
      </header>

      {hasContract && contract ? (
        <HeroStrip
          variant="overview"
          eyebrow={eyebrow}
          primaryValue={fmtCurrency(gov.governed, currency)}
          subLine={
            <>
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
