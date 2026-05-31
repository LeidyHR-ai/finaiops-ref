import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { signContract } from '@/server/services/tag-contract';
import { resolveTenantId } from '@/lib/config/tenant';
import type { ContractDraft } from '@/lib/tag-quality/contract-types';

export const runtime = 'nodejs';

/**
 * POST /api/tag-contract/sign — firma un contrato nuevo.
 *
 * Body: ContractDraft (tenantId opcional; se resuelve via resolveTenantId() si no viene).
 * Auth: requiere sesión NextAuth válida con user.id.
 * Respuestas:
 *  - 200 { contract, mdPath } en éxito
 *  - 400 JSON inválido o keys vacías
 *  - 401 sin sesión
 *  - 500 error inesperado del servicio (incluye fallos de blob)
 */
export async function POST(req: Request) {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!session?.user || !userId) {
    return NextResponse.json({ error: 'no auth' }, { status: 401 });
  }

  let body: Partial<ContractDraft>;
  try {
    body = (await req.json()) as Partial<ContractDraft>;
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }

  if (!body.keys || body.keys.length === 0) {
    return NextResponse.json({ error: 'keys requeridas' }, { status: 400 });
  }

  const draft: ContractDraft = {
    tenantId: body.tenantId ?? resolveTenantId(),
    keys: body.keys,
    subOverrides: body.subOverrides,
    notes: body.notes,
  };

  try {
    const result = await signContract(draft, userId);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
