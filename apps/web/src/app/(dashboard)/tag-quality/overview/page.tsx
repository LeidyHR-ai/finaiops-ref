import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { runQuickWins } from '@/lib/fabric/queries/tag-quick-wins';
import { getActiveContract } from '@/server/services/tag-contract';
import { firstOfMonth, firstOfNextMonthInTenantTz, dateLit } from '@/lib/util/sql-dates';
import { QualityCoveragePills } from '@/components/tag-quality/quality-coverage-pills';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { QuickWinsTable } from '@/components/tag-quality/quick-wins-table';
import Link from 'next/link';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickStr(v: string | string[] | undefined): string | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export default async function TagQualityOverviewPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  const tenantId = getSessionTenantId(session);
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const [metrics, contract] = await Promise.all([
    getTagQualityMetrics(tenantId, { subAccountId: pickStr(sp.sub) ?? undefined }),
    getActiveContract(tenantId),
  ]);
  const hasContract = (contract?.keys.length ?? 0) > 0;
  const requiredKeys = (contract?.keys ?? []).filter((k) => k.isRequired).map((k) => k.name);
  const quickWins = await runQuickWins({
    requiredKeys,
    monthStartISO: dateLit(firstOfMonth()),
    monthEndISO: dateLit(firstOfNextMonthInTenantTz()),
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Resumen</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Tag policy y costos sin etiquetar al detalle. Métricas del mes vigente.
        </p>
      </header>

      <QualityCoveragePills
        calidad={metrics.calidad}
        cobertura={metrics.cobertura}
        hasContract={hasContract}
      />

      <ContractWarningBanner warnings={metrics.warnings} />

      <QuickWinsTable rows={quickWins} currency={filters.cur || 'USD'} />

      <div>
        <Link
          href="/tag-quality/coverage"
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          Ver todo en Cobertura →
        </Link>
      </div>
    </div>
  );
}
