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
      <h2 className="text-base font-medium">
        {existing ? 'Reabrir contrato' : 'Firmar contrato inicial'}
      </h2>
      <p className="text-muted-foreground text-sm">
        Defina qué keys son canónicas, sus valores aprobados y si son requeridas. Al firmar, se
        genera una nueva versión del contrato.
      </p>
      <ContractWizard initialKeys={existing?.keys} />
    </div>
  );
}
