import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { getActiveContract } from '@/server/services/tag-contract';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { Suspense } from 'react';
import { TagQualityTabsNav } from '@/components/tag-quality/tag-quality-tabs-nav';
import { ContractStatusBadge } from '@/components/tag-quality/contract-status-badge';
import { PageControlBar } from '@/components/layout/page-control-bar';
import { Skeleton } from '@/components/ui/skeleton';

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

  const [contract, metrics] = await Promise.all([
    tenantId ? getActiveContract(tenantId) : Promise.resolve(null),
    tenantId ? getTagQualityMetrics(tenantId) : Promise.resolve(null),
  ]);
  const hasWarnings = (metrics?.warnings.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Analítica de Tags
        </p>
        <ContractStatusBadge version={contract?.version ?? null} hasWarnings={hasWarnings} />
      </div>
      <div className="border-b">
        <TagQualityTabsNav hasWarnings={hasWarnings} />
      </div>
      <Suspense
        fallback={
          <div className="bg-card flex flex-wrap items-end gap-3 rounded-md border p-3">
            <Skeleton className="h-9 w-56" />
            <div className="flex flex-col gap-1">
              <Skeleton className="h-3 w-8" />
              <Skeleton className="h-9 w-40" />
            </div>
          </div>
        }
      >
        <PageControlBar />
      </Suspense>
      {children}
    </div>
  );
}
