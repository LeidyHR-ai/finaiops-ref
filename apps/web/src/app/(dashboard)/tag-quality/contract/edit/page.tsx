import { redirect } from 'next/navigation';
import { getActiveContract } from '@/server/services/tag-contract';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { ContractWizard } from '@/components/tag-quality/contract-wizard';

export default async function TagQualityContractEditPage() {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  const existing = await getActiveContract(getSessionTenantId(session));

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {existing ? 'Reabrir contrato' : 'Firmar contrato inicial'}
        </h1>
        <p className="text-muted-foreground text-sm">
          Defina qué etiquetas son canónicas, sus valores aprobados y si son requeridas. Al firmar,
          se genera una nueva versión del contrato.
        </p>
      </header>
      <ContractWizard initialKeys={existing?.keys} />
    </div>
  );
}
