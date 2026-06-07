import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getActiveContract } from '@/server/services/tag-contract';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { SubOverrideForm } from '@/components/tag-quality/sub-override-form';
import { listKnownSubAccounts } from '@/lib/fabric/sub-account-map';
import { subAccountName } from '@/lib/fabric/sub-account-map';
import { Card } from '@/components/ui/card';

export default async function TagQualitySubOverridesPage() {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  const contract = await getActiveContract(getSessionTenantId(session));
  if (!contract) {
    return (
      <Card className="p-4">
        <p className="text-sm">
          Firme primero un{' '}
          <Link href="/tag-quality/contract/edit" className="underline">
            contrato global
          </Link>
          .
        </p>
      </Card>
    );
  }

  // Sub list comes from the hardcoded map (sub-account-map.ts) — same source
  // used by /api/dimensions/subs. Multi-tenant en Fase 1 lo migra a Postgres.
  const subs = listKnownSubAccounts();

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Excepciones por suscripción</h1>
        <p className="text-muted-foreground text-sm">
          Cada suscripción puede declarar exceptuada una etiqueta del contrato global cuando aplica.
          No puede inventar etiquetas distintas — solo eximir.
        </p>
      </header>

      <Card className="px-4">
        <h2 className="text-sm font-medium">Crear excepción</h2>
        <p className="text-muted-foreground mt-1 mb-3 text-xs">
          Solo se permiten excepciones sobre etiquetas del contrato global.
        </p>
        <SubOverrideForm contract={contract} subs={subs} />
      </Card>

      {contract.subOverrides.length > 0 && (
        <Card className="px-4">
          <h2 className="text-sm font-medium">Excepciones activas</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {contract.subOverrides.map((o, i) => (
              <li key={i}>
                <strong>{subAccountName(o.subAccountId)}</strong>: <code>{o.keyName}</code>{' '}
                exceptuada
                {o.notes && ` — ${o.notes}`}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
