import { getDb } from '@/lib/postgres/client';
import {
  tagContracts,
  tagContractKeys,
  tagContractValues,
  tagContractSubOverrides,
} from '@/lib/postgres/schema/tag-quality';
import { eq, and, desc } from 'drizzle-orm';
import type { Contract, ContractDraft } from '@/lib/tag-quality/contract-types';

/**
 * Persiste el contrato como una nueva versión y marca las anteriores como
 * superseded. Es una operación transaccional: si falla cualquier paso,
 * ninguna fila queda escrita.
 */
export async function createContract(draft: ContractDraft, signedBy: string): Promise<Contract> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    // 1. Get max version for this tenant.
    const latest = await tx
      .select({ version: tagContracts.version })
      .from(tagContracts)
      .where(eq(tagContracts.tenantId, draft.tenantId))
      .orderBy(desc(tagContracts.version))
      .limit(1);
    const nextVersion = (latest[0]?.version ?? 0) + 1;

    // 2. Mark previous active(s) as superseded.
    if (latest.length > 0) {
      await tx
        .update(tagContracts)
        .set({ status: 'superseded' })
        .where(and(eq(tagContracts.tenantId, draft.tenantId), eq(tagContracts.status, 'active')));
    }

    // 3. Insert new contract row.
    const insertedContract = await tx
      .insert(tagContracts)
      .values({
        tenantId: draft.tenantId,
        version: nextVersion,
        signedBy,
        status: 'active',
        notes: draft.notes,
      })
      .returning();
    const contractRow = insertedContract[0];
    if (!contractRow) {
      throw new Error('Falló la inserción del contrato (returning vacío)');
    }

    // 4. Insert keys + values.
    for (const key of draft.keys) {
      const insertedKey = await tx
        .insert(tagContractKeys)
        .values({
          contractId: contractRow.id,
          keyName: key.name,
          isRequired: key.isRequired,
        })
        .returning();
      const keyRow = insertedKey[0];
      if (!keyRow) {
        throw new Error(`Falló la inserción de la key "${key.name}"`);
      }

      for (const value of key.values) {
        await tx.insert(tagContractValues).values({
          contractKeyId: keyRow.id,
          valueName: value.name,
          isOpenSet: value.isOpenSet,
        });
      }
    }

    // 5. Sub overrides.
    if (draft.subOverrides?.length) {
      for (const override of draft.subOverrides) {
        await tx.insert(tagContractSubOverrides).values({
          contractId: contractRow.id,
          subAccountId: override.subAccountId,
          keyName: override.keyName,
          aflojaRequerida: override.aflojaRequerida,
          notes: override.notes,
        });
      }
    }

    return {
      id: contractRow.id,
      tenantId: contractRow.tenantId,
      version: contractRow.version,
      signedAt: contractRow.signedAt,
      signedBy: contractRow.signedBy,
      status: contractRow.status as Contract['status'],
      notes: contractRow.notes ?? undefined,
      keys: draft.keys,
      subOverrides: draft.subOverrides ?? [],
    };
  });
}
