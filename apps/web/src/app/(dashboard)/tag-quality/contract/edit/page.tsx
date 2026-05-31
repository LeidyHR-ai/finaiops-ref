import { getActiveContract } from '@/server/services/tag-contract';
import { resolveTenantId } from '@/lib/config/tenant';
import { ContractWizard } from '@/components/tag-quality/contract-wizard';

export default async function TagQualityContractEditPage() {
  const existing = await getActiveContract(resolveTenantId());

  return (
    <div className="space-y-6">
      <h2 className="text-base font-medium">
        {existing ? 'Reabrir contrato' : 'Firmar contrato inicial'}
      </h2>
      <p className="text-muted-foreground text-sm">
        Definí qué keys son canónicas, sus values aprobados y si son requeridas. Al firmar, se
        genera una nueva versión del contrato y se sube como Markdown al storage.
      </p>
      <ContractWizard initialKeys={existing?.keys} />
    </div>
  );
}
