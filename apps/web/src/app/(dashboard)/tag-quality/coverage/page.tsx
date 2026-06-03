import { resolveTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { getActiveContract } from '@/server/services/tag-contract';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { ByTagView, type NonContractMetric } from './_components/by-tag-view';
import { firstOfMonth, dateLit } from '@/lib/util/sql-dates';
import { getSingleKeyCoverage } from '@/lib/fabric/queries/tag-coverage';
import { resolveSelectedKey } from '@/lib/tag-quality/resolve-selected-key';
import Link from 'next/link';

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
  const subFilter = pickStr(sp.sub);

  const [metrics, contract] = await Promise.all([
    getTagQualityMetrics(tenantId, { subAccountId: subFilter ?? undefined }),
    getActiveContract(tenantId),
  ]);

  const contractKeyNames = contract?.keys.map((k) => k.name) ?? [];
  const hasContract = contractKeyNames.length > 0;
  const currency = filters.cur || 'USD';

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
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Cobertura</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {hasContract
            ? 'Explore la cobertura del contrato y haga drill-down por key.'
            : 'Explore qué porcentaje del costo tiene cada key.'}
        </p>
      </header>

      {!hasContract && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900/40 dark:bg-amber-950/30">
          <p className="font-medium">Firme el contrato para habilitar métricas estratégicas.</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Por ahora se muestra cobertura por la key con más costo detectada en los datos del
            tenant. Es un proxy exploratorio.{' '}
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

      <ByTagView
        byKey={metrics.byKey}
        contractKeyNames={contractKeyNames}
        selectedKey={selectedKey}
        currency={currency}
        nonContractMetric={nonContractMetric}
        coberturaContrato={metrics.cobertura}
        hasContract={hasContract}
        defaultExplorerKey={metrics.defaultExplorerKey}
      />
    </div>
  );
}
