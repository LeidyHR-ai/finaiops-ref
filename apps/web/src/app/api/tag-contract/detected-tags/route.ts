import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { getDetectedTagKeys } from '@/lib/fabric/queries/tags';

export const runtime = 'nodejs';

/**
 * GET /api/tag-contract/detected-tags — lista de tag_keys ya presentes en
 * los datos del cliente, ordenadas por costo descendente.
 *
 * Sirve al wizard de firma para mostrarle al cliente qué tags existen ya
 * en su tenant y permitirle agregarlas al contrato con un click.
 *
 * Auth: requiere sesión NextAuth válida.
 * Respuesta: 200 con array de {tag_key, total_cost, values_count}.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'no auth' }, { status: 401 });
  }
  try {
    const detected = await getDetectedTagKeys({ limit: 20, lookbackDays: 90 });
    return NextResponse.json({ detected });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
