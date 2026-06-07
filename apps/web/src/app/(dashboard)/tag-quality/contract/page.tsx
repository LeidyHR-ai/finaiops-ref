import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getActiveContract } from '@/server/services/tag-contract';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { HeroStrip } from '@/components/tag-quality/hero-strip';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';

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

export default async function TagQualityContractPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  const tenantId = getSessionTenantId(session);
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const subId = pickStr(sp.sub);

  const [contract, metrics, rawSubs] = await Promise.all([
    getActiveContract(tenantId),
    getTagQualityMetrics(tenantId, { subAccountId: subId ?? undefined }),
    listSubAccounts(),
  ]);

  const currency = filters.cur || 'USD';
  const subName = subId && rawSubs.find((s) => s.sub_account_id === subId)?.sub_account_name;

  if (!contract) {
    const gov = metrics.governance;
    const eyebrowBase = 'SIN CONTRATO FIRMADO';
    const eyebrow = subName ? `${eyebrowBase} — ${subName}` : eyebrowBase;
    return (
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">Contrato</h1>
        </header>
        <HeroStrip
          variant="contract"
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
      </div>
    );
  }

  const fmtDateLong = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' });
  const gov = metrics.governance;
  const pct = gov.total === 0 ? 0 : Math.round((gov.governed / gov.total) * 100);
  const excluded = gov.excludedRequiredKeys;
  const footnote =
    excluded.length > 0
      ? `✱ excluyendo ${excluded.join(', ')} (defecto detectado abajo)`
      : undefined;

  const eyebrowBase = 'GOBIERNO DEL CONTRATO';
  const eyebrow = subName ? `${eyebrowBase} — ${subName}` : eyebrowBase;

  // Mapa key → costMonth para la columna "$ del mes con esa etiqueta presente"
  const costByKey = new Map(metrics.byKey.map((k) => [k.key, k.costMonth]));
  // Mapa subAccountId → subAccountName para mostrar nombres legibles en
  // la lista de excepciones (M48). El GUID queda accesible via title="" para
  // debugging técnico de quien tenga que cruzar contra Azure Portal.
  const subNameById = new Map(rawSubs.map((s) => [s.sub_account_id, s.sub_account_name]));
  const subDisplay = (id: string) => subNameById.get(id) ?? id;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Contrato</h1>
          <Link
            href="/tag-quality/contract/edit"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Reabrir contrato
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">Anclado v{contract.version}</Badge>
          <span className="text-muted-foreground text-sm">
            desde {fmtDateLong.format(contract.signedAt)}
          </span>
        </div>
      </header>

      <HeroStrip
        variant="contract"
        eyebrow={eyebrow}
        primaryValue={fmtCurrency(gov.governed, currency)}
        subLine={
          <>
            Esta versión gobierna {pct}% de {fmtCurrency(gov.total, currency)} del mes.{' '}
            {fmtCurrency(gov.escaping, currency)} escapan al gobierno.
          </>
        }
        footnote={footnote}
      />

      <ContractWarningBanner
        warnings={metrics.warnings}
        magnitudes={metrics.warningMagnitudes}
        currency={currency}
      />

      <Card className="px-4">
        <h2 className="text-sm font-medium">Etiquetas canónicas — qué pide el contrato</h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-foreground/10 text-muted-foreground border-b text-xs tracking-wide uppercase">
              <th className="py-2 text-left font-medium">Etiqueta</th>
              <th className="py-2 text-left font-medium">Requerida</th>
              <th className="py-2 text-left font-medium">Valores aceptados</th>
              <th className="py-2 text-right font-medium">$ del mes con esa etiqueta presente</th>
            </tr>
          </thead>
          <tbody>
            {contract.keys.map((k) => {
              const cost = costByKey.get(k.name) ?? 0;
              const labels = k.values
                .map((v) => (v.isOpenSet ? 'libre' : v.name))
                .filter((s): s is string => Boolean(s && s.trim() !== ''));
              return (
                <tr key={k.name} className="border-foreground/10 border-b">
                  <td className="py-2 font-mono text-xs">{k.name}</td>
                  <td className="py-2 text-xs">{k.isRequired ? 'Sí' : 'No'}</td>
                  <td className="py-2 text-xs">
                    {labels.length === 0 ? (
                      <span className="text-amber-700 dark:text-amber-300">
                        (sin valores — reabrir contrato)
                      </span>
                    ) : (
                      labels.join(', ')
                    )}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {labels.length === 0 ? '—' : fmtCurrency(cost, currency)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {contract.subOverrides.length > 0 && (
        <Card className="px-4">
          <h2 className="text-sm font-medium">Excepciones por suscripción</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {contract.subOverrides.map((o, i) => (
              // M48 cerrado en Sprint 4: mostramos nombre de sub legible vía
              // subDisplay() con el GUID accesible en title="" para debugging.
              // M49 (prosa <li> → tabla densa) sigue en backlog Sprint 4+.
              <li key={i}>
                <strong title={o.subAccountId}>{subDisplay(o.subAccountId)}</strong>:{' '}
                <code>{o.keyName}</code> exceptuada
                {o.notes && ` — ${o.notes}`}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
