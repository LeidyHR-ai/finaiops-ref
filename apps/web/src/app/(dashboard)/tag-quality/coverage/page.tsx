import { resolveTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { getActiveContract } from '@/server/services/tag-contract';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { CoverageTabs } from '@/components/tag-quality/coverage-tabs';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { ByTagView } from './_components/by-tag-view';
import { MatrixView } from './_components/matrix-view';
import { ComplianceView } from './_components/compliance-view';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickStr(v: string | string[] | undefined): string | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export default async function TagQualityCoveragePage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const tenantId = resolveTenantId();
  const view = pickStr(sp.view) ?? 'by-tag';
  const selectedKey = pickStr(sp.key);

  const [metrics, contract, rawSubs] = await Promise.all([
    getTagQualityMetrics(tenantId),
    getActiveContract(tenantId),
    listSubAccounts(),
  ]);
  const subs = rawSubs.map((r) => ({
    subAccountId: r.sub_account_id,
    subAccountName: r.sub_account_name,
  }));

  const contractKeyNames = contract?.keys.map((k) => k.name) ?? [];
  const hasContract = (contract?.keys.length ?? 0) > 0;
  const hasContractValues = !!contract?.keys.some((k) =>
    k.values.some((v) => v.name && v.name.trim() !== ''),
  );
  const currency = filters.cur || 'USD';

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Cobertura</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Tres vistas: por tag específico, matriz del contrato, y compliance cruzado.
        </p>
      </header>

      <CoverageTabs subs={subs} hasContract={hasContract} hasContractValues={hasContractValues} />

      <ContractWarningBanner warnings={metrics.warnings} />

      {view === 'by-tag' && (
        <ByTagView
          byKey={metrics.byKey}
          contractKeyNames={contractKeyNames}
          selectedKey={selectedKey}
          currency={currency}
        />
      )}
      {view === 'matrix' && hasContract && (
        <MatrixView byKey={metrics.byKey} currency={currency} />
      )}
      {view === 'compliance' && hasContractValues && (
        <ComplianceView metrics={metrics} currency={currency} />
      )}
    </div>
  );
}
