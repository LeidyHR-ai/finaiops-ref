import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { addSubOverride } from '@/server/services/tag-contract';
import { getSessionTenantId } from '@/lib/config/tenant';

export const runtime = 'nodejs';

/**
 * POST /api/tag-contract/sub-override — afloja la obligatoriedad de una key
 * para una sub específica del tenant.
 *
 * Body: { subAccountId, keyName, notes? }.
 * Auth: requiere sesión NextAuth válida.
 * Respuestas:
 *  - 200 { subAccountId, keyName, aflojaRequerida, notes? } en éxito
 *  - 400 JSON inválido, campos requeridos faltantes, o errores de validación
 *    del servicio ("key no existe" / "key no es requerida")
 *  - 401 sin sesión
 *  - 500 error inesperado del servicio
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'no auth' }, { status: 401 });
  }

  let body: { subAccountId?: string; keyName?: string; notes?: string };
  try {
    body = (await req.json()) as { subAccountId?: string; keyName?: string; notes?: string };
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }

  if (!body.subAccountId || !body.keyName) {
    return NextResponse.json({ error: 'subAccountId y keyName requeridos' }, { status: 400 });
  }

  try {
    const result = await addSubOverride(
      getSessionTenantId(session),
      body.subAccountId,
      body.keyName,
      body.notes,
    );
    return NextResponse.json(result);
  } catch (err) {
    const msg = (err as Error).message;
    const status = msg.includes('no existe') || msg.includes('no es requerida') ? 400 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
