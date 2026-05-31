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

  // Server-side validation defense-in-depth: el wizard valida antes de POST,
  // pero un caller fuera del wizard (curl, MCP, tag-curator) puede mandar
  // basura. Rechazar keys sin values utilizables.
  const seenNames = new Set<string>();
  for (const k of body.keys) {
    const name = (k.name ?? '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Cada key necesita un nombre' }, { status: 400 });
    }
    if (seenNames.has(name)) {
      return NextResponse.json({ error: `La key "${name}" aparece duplicada` }, { status: 400 });
    }
    seenNames.add(name);
    const hasOpenSet = (k.values ?? []).some((v) => v.isOpenSet);
    const hasCanonicalValue = (k.values ?? []).some(
      (v) => !v.isOpenSet && (v.name ?? '').trim() !== '',
    );
    if (!hasOpenSet && !hasCanonicalValue) {
      return NextResponse.json(
        {
          error: `La key "${name}" no tiene values: marca "Values libres" o escribe al menos un value canónico`,
        },
        { status: 400 },
      );
    }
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
