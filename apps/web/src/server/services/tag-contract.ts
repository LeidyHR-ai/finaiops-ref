import { getDb } from '@/lib/postgres/client';
import {
  tagContracts,
  tagContractKeys,
  tagContractValues,
  tagContractSubOverrides,
} from '@/lib/postgres/schema/tag-quality';
import { eq, and, desc } from 'drizzle-orm';
import type { Contract, ContractDraft } from '@/lib/tag-quality/contract-types';
import { renderContractMd } from '@/lib/tag-quality/contract-md';
import { uploadContractMd } from '@/lib/azure/blob';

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

/**
 * Lee el contrato activo de un tenant y lo hidrata con keys, values y
 * sub overrides. Retorna null si no hay contrato activo. Los reads son
 * no-transaccionales: Postgres MVCC garantiza un snapshot consistente
 * dentro de cada query, suficiente para esta hidratación read-only.
 */
export async function getActiveContract(tenantId: string): Promise<Contract | null> {
  const db = await getDb();

  const contractRows = await db
    .select()
    .from(tagContracts)
    .where(and(eq(tagContracts.tenantId, tenantId), eq(tagContracts.status, 'active')))
    .limit(1);
  const contractRow = contractRows[0];
  if (!contractRow) return null;

  const keyRows = await db
    .select()
    .from(tagContractKeys)
    .where(eq(tagContractKeys.contractId, contractRow.id));

  const keys = await Promise.all(
    keyRows.map(async (kr) => {
      const valueRows = await db
        .select()
        .from(tagContractValues)
        .where(eq(tagContractValues.contractKeyId, kr.id));
      return {
        name: kr.keyName,
        isRequired: kr.isRequired,
        values: valueRows.map((v) => ({ name: v.valueName, isOpenSet: v.isOpenSet })),
      };
    }),
  );

  const overrideRows = await db
    .select()
    .from(tagContractSubOverrides)
    .where(eq(tagContractSubOverrides.contractId, contractRow.id));

  return {
    id: contractRow.id,
    tenantId: contractRow.tenantId,
    version: contractRow.version,
    signedAt: contractRow.signedAt,
    signedBy: contractRow.signedBy,
    status: contractRow.status as Contract['status'],
    notes: contractRow.notes ?? undefined,
    keys,
    subOverrides: overrideRows.map((o) => ({
      subAccountId: o.subAccountId,
      keyName: o.keyName,
      aflojaRequerida: o.aflojaRequerida,
      notes: o.notes ?? undefined,
    })),
  };
}

/**
 * Afloja la obligatoriedad de una key para una sub específica del tenant.
 * Valida que: (a) exista contrato activo, (b) la key exista en el contrato,
 * (c) la key sea required globalmente — si no, no hay nada que aflojar.
 * Los errores se lanzan en español para que la UI los pueda mostrar tal cual.
 */
export async function addSubOverride(
  tenantId: string,
  subAccountId: string,
  keyName: string,
  notes?: string,
): Promise<{ subAccountId: string; keyName: string; aflojaRequerida: boolean; notes?: string }> {
  const contract = await getActiveContract(tenantId);
  if (!contract) {
    throw new Error(`No hay contrato activo para tenant ${tenantId}`);
  }
  const key = contract.keys.find((k) => k.name === keyName);
  if (!key) {
    throw new Error(`La key "${keyName}" no existe en el contrato`);
  }
  if (!key.isRequired) {
    throw new Error(`La key "${keyName}" no es requerida globalmente — no hay nada que aflojar`);
  }

  const db = await getDb();
  await db.insert(tagContractSubOverrides).values({
    contractId: contract.id,
    subAccountId,
    keyName,
    aflojaRequerida: true,
    notes,
  });

  return { subAccountId, keyName, aflojaRequerida: true, notes };
}

export interface SignResult {
  contract: Contract;
  mdPath: string;
}

/**
 * Firma el contrato (Postgres) + materializa MD legible (Blob).
 * Orquesta createContract → renderContractMd → uploadContractMd.
 */
export async function signContract(draft: ContractDraft, signedBy: string): Promise<SignResult> {
  const contract = await createContract(draft, signedBy);
  const md = renderContractMd(contract);
  const upload = await uploadContractMd(contract.tenantId, contract.version, md);
  return { contract, mdPath: upload.path };
}
