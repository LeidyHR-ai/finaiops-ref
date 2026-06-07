import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { getGovernanceTotals } from '@/lib/fabric/queries/tag-governance';
import { dateLit, firstOfMonth, firstOfNextMonthInTenantTz } from '@/lib/util/sql-dates';
import { TAG_KEY_SAFE_RE } from '@/lib/tag-quality/tag-key-safe';

export const runtime = 'nodejs';

/**
 * POST /api/tag-contract/estimate-governance — Sprint 2.5 (M18).
 *
 * Devuelve la cifra exacta del mes vigente que un contrato propuesto
 * gobernaría, computada server-side contra silver_focus_cost. Es el footer
 * "live" del wizard: el cliente edita keys, el cliente arma una
 * aproximación instantánea desde `detected[]` y este endpoint la reemplaza
 * con la verdad del mes.
 *
 * Semántica OPTIMISTA (A-M18-B): required-sin-values se incluye igual — la
 * estimación supone que los valores existirán al firmar. El footer muestra
 * un warning muted cuando hay required-sin-values en la lista.
 *
 * Body: { keys: Array<{ name: string; isRequired: boolean }> }.
 * Auth: requiere sesión NextAuth válida; tenantId siempre desde sesión.
 * Respuestas:
 *  - 200 { governed, total, monthStartISO, monthEndISO }
 *  - 400 JSON inválido, body shape inválido, etiqueta con chars no permitidos
 *  - 401 sin sesión
 *  - 500 Fabric falló (pool ya reintenta on-transient)
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'no auth' }, { status: 401 });
  }
  // Tenant resolución defensiva: aunque este endpoint no consulta tablas
  // por-tenant directamente (las cifras vienen de silver_focus_cost del
  // workspace de Fabric, único por tenant en single-tenant TI724), exigir
  // sesión válida evita estimaciones anónimas.
  getSessionTenantId(session);

  let body: { keys?: Array<{ name?: string; isRequired?: boolean }> };
  try {
    body = (await req.json()) as { keys?: Array<{ name?: string; isRequired?: boolean }> };
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }

  if (!Array.isArray(body.keys)) {
    return NextResponse.json({ error: 'keys debe ser arreglo' }, { status: 400 });
  }

  const monthStartISO = dateLit(firstOfMonth());
  const monthEndISO = dateLit(firstOfNextMonthInTenantTz());

  // Filtrar a required server-side (estimación = gobernanza, opcionales no
  // cuentan). Validar cada nombre con TAG_KEY_SAFE_RE antes de interpolar.
  const requiredNames: string[] = [];
  for (const k of body.keys) {
    if (!k.isRequired) continue;
    const name = (k.name ?? '').trim();
    if (name === '') continue;
    if (!TAG_KEY_SAFE_RE.test(name)) {
      return NextResponse.json({ error: 'Etiqueta con caracteres no permitidos' }, { status: 400 });
    }
    requiredNames.push(name);
  }

  try {
    const totals = await getGovernanceTotals({
      requiredKeys: requiredNames,
      monthStartISO,
      monthEndISO,
    });
    return NextResponse.json({
      governed: totals.governed,
      total: totals.total,
      monthStartISO,
      monthEndISO,
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
