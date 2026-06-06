import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getActiveContract } from '@/server/services/tag-contract';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { Card } from '@/components/ui/card';

export default async function TagQualityContractPage() {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  const contract = await getActiveContract(getSessionTenantId(session));

  if (!contract) {
    return (
      <div className="space-y-6">
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-medium">Sin contrato firmado todavía</h3>
          <p className="text-muted-foreground text-sm">
            El tenant aún no tiene un contrato de Analítica de Tags firmado. Inicie el proceso para
            activar las métricas de Cobertura y Calidad.
          </p>
          <Link
            href="/tag-quality/contract/edit"
            className="mt-3 inline-block rounded border px-3 py-1 text-sm"
          >
            Firmar contrato
          </Link>
        </Card>
      </div>
    );
  }

  const fmtDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' });

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-medium">Contrato vigente — Versión {contract.version}</h3>
          <Link href="/tag-quality/contract/edit" className="text-sm underline">
            Reabrir contrato
          </Link>
        </div>
        <p className="text-muted-foreground mt-2 text-xs">
          Firmado: {fmtDate.format(contract.signedAt)}
        </p>
      </Card>

      <Card className="p-4">
        <h4 className="mb-3 text-sm font-medium">Keys canónicas</h4>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground text-left">
              <th className="py-1">Key</th>
              <th>Requerida</th>
              <th>Values</th>
            </tr>
          </thead>
          <tbody>
            {contract.keys.map((k) => (
              <tr key={k.name} className="border-t">
                <td className="py-2 font-mono text-xs">{k.name}</td>
                <td>{k.isRequired ? 'Sí' : 'No'}</td>
                <td className="text-xs">
                  {(() => {
                    const labels = k.values
                      .map((v) => (v.isOpenSet ? 'libre' : v.name))
                      .filter((s): s is string => Boolean(s && s.trim() !== ''));
                    return labels.length === 0 ? (
                      <span className="text-amber-600">(sin values — reabrir contrato)</span>
                    ) : (
                      labels.join(', ')
                    );
                  })()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {contract.subOverrides.length > 0 && (
        <Card className="p-4">
          <h4 className="mb-3 text-sm font-medium">Excepciones por subscripción</h4>
          <ul className="space-y-2 text-sm">
            {contract.subOverrides.map((o, i) => (
              <li key={i}>
                <strong>{o.subAccountId}</strong>: <code>{o.keyName}</code> exceptuada
                {o.notes && ` — ${o.notes}`}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
