import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { getActiveContract } from '@/server/services/tag-contract';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { SubFilterBar } from '@/components/tag-quality/sub-filter-bar';
import { TagQualityTabsNav } from '@/components/tag-quality/tag-quality-tabs-nav';
import { ContractStatusBadge } from '@/components/tag-quality/contract-status-badge';

/**
 * Layout server component de Analítica de Tags.
 *
 * Sprint 5 (M1, M2, M21, M39):
 * - El título "Analítica de Tags" baja a eyebrow (uppercase muted) para que
 *   cada page mantenga su propio H1 (M1 — dejaba dos H1 above-the-fold).
 * - `ContractStatusBadge` muestra el estado del contrato vigente (M21).
 * - Las tabs se aíslan en `TagQualityTabsNav` (client) — el layout permanece
 *   server component (Next.js 16 RSC), y la tab activa se detecta con
 *   `usePathname` adentro (M2, M39).
 *
 * Resolución de sesión: el layout intenta `auth()` pero NO redirige si falla.
 * Las page components ya hacen su propio `redirect('/sign-in')`. Con sesión
 * inválida el header degrada gracefully (`version=null`, `hasWarnings=false`)
 * en vez de romper el render de toda la sub-app.
 */
export default async function TagQualityLayout({ children }: { children: React.ReactNode }) {
  const session = await auth().catch(() => null);
  let tenantId: string | null = null;
  try {
    tenantId = session ? getSessionTenantId(session) : null;
  } catch {
    tenantId = null;
  }

  const [rawSubs, contract, metrics] = await Promise.all([
    listSubAccounts(),
    tenantId ? getActiveContract(tenantId) : Promise.resolve(null),
    tenantId ? getTagQualityMetrics(tenantId) : Promise.resolve(null),
  ]);
  const subs = rawSubs.map((r) => ({
    subAccountId: r.sub_account_id,
    subAccountName: r.sub_account_name,
  }));
  const hasWarnings = (metrics?.warnings.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Analítica de Tags
        </p>
        <ContractStatusBadge version={contract?.version ?? null} hasWarnings={hasWarnings} />
      </div>
      <div className="flex items-end justify-between gap-4 border-b">
        <TagQualityTabsNav hasWarnings={hasWarnings} />
        <div className="pb-2">
          <SubFilterBar subs={subs} />
        </div>
      </div>
      {children}
    </div>
  );
}
