import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getActiveContract } from '@/server/services/tag-contract';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { getOverrideCounterfactual } from '@/lib/fabric/queries/tag-governance';
import { dateLit, firstOfMonth, firstOfNextMonthInTenantTz } from '@/lib/util/sql-dates';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { HeroStrip } from '@/components/tag-quality/hero-strip';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';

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

export default async function TagQualityContractPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  const tenantId = getSessionTenantId(session);
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  // Filtro multi-sub canónico (PageControlBar). Vacío = todas.
  const subAccountIds: readonly string[] | undefined =
    filters.subs.length > 0 ? filters.subs : undefined;

  const [contract, metrics, rawSubs] = await Promise.all([
    getActiveContract(tenantId),
    getTagQualityMetrics(tenantId, { subAccountIds }),
    listSubAccounts(),
  ]);

  const currency = filters.cur || 'USD';
  // Eyebrow muestra nombre cuando hay 1 sub seleccionada; "N subs" si hay varias.
  const subName =
    subAccountIds && subAccountIds.length === 1
      ? (rawSubs.find((s) => s.sub_account_id === subAccountIds[0])?.sub_account_name ?? null)
      : subAccountIds && subAccountIds.length > 1
        ? `${subAccountIds.length} subs`
        : null;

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

  // Sprint 2.5 (M19): precomputo server-side de "$ no-gobernado por esta
  // excepción este mes" para cada override persistido. Fórmula ESTRICTA
  // (A-M19-A): suma del gasto del sub donde TODAS las otras required-keys
  // del contrato están presentes Y la target está ausente. Mes vigente
  // (A-M19-C). N queries serializadas — aceptable para N ≤ 10. Si crece,
  // se mueve a un GROUP BY en otra iteración.
  const monthStartISO = dateLit(firstOfMonth());
  const monthEndISO = dateLit(firstOfNextMonthInTenantTz());
  const overrideDeltas = await Promise.all(
    contract.subOverrides.map((o) =>
      getOverrideCounterfactual({
        subAccountId: o.subAccountId,
        exemptKey: o.keyName,
        otherRequiredKeys: contract.keys
          .filter((k) => k.isRequired && k.name !== o.keyName)
          .map((k) => k.name),
        monthStartISO,
        monthEndISO,
      }),
    ),
  );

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
            {contract.subOverrides.map((o, i) => {
              // M48 cerrado en Sprint 4: mostramos nombre de sub legible vía
              // subDisplay() con el GUID accesible en title="" para debugging.
              // M49 (prosa <li> → tabla densa) sigue en backlog Sprint 4+.
              // Sprint 2.5 (M19): sufijo con $ no-gobernado por la excepción
              // este mes — A-M19-D: mostramos línea incluso con delta=0 para
              // que el usuario vea que la herramienta calculó y confirmó.
              const delta = overrideDeltas[i] ?? 0;
              return (
                <li key={i} className="space-y-0.5">
                  <div>
                    <strong title={o.subAccountId}>{subDisplay(o.subAccountId)}</strong>:{' '}
                    <code>{o.keyName}</code> exceptuada
                    {o.notes && ` — ${o.notes}`}
                  </div>
                  <div className="text-muted-foreground text-xs tabular-nums">
                    {delta > 0
                      ? `$ no-gobernado por esta excepción este mes: ${fmtCurrency(delta, currency)}`
                      : 'Sin impacto este mes — $0'}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
