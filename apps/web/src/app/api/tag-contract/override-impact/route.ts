import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { getSessionTenantId } from '@/lib/config/tenant';
import { getActiveContract } from '@/server/services/tag-contract';
import { getOverrideCounterfactual } from '@/lib/fabric/queries/tag-governance';
import { dateLit, firstOfMonth, firstOfNextMonthInTenantTz } from '@/lib/util/sql-dates';
import { TAG_KEY_SAFE_RE } from '@/lib/tag-quality/tag-key-safe';

export const runtime = 'nodejs';

/**
 * POST /api/tag-contract/override-impact — Sprint 2.5 (M19).
 *
 * Devuelve el $ del mes vigente que dejaría de quedar bajo gobierno si se
 * exceptúa `exemptKey` para la suscripción `subAccountId`. Fórmula
 * ESTRICTA (A-M19-A): suma BilledCost donde TODAS las otras required
 * están presentes Y la target está ausente, filtrado por sub.
 *
 * Body: { subAccountId: string; exemptKey: string }.
 * Auth: requiere sesión NextAuth válida; tenantId desde sesión. La
 * `exemptKey` debe existir como required en el contrato activo del tenant.
 * Respuestas:
 *  - 200 { delta, monthStartISO, monthEndISO }
 *  - 400 JSON inválido, campos faltantes, key inválida o key no es required
 *  - 401 sin sesión
 *  - 500 Fabric falló
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'no auth' }, { status: 401 });
  }
  const tenantId = getSessionTenantId(session);

  let body: { subAccountId?: string; exemptKey?: string };
  try {
    body = (await req.json()) as { subAccountId?: string; exemptKey?: string };
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 });
  }

  const subAccountId = (body.subAccountId ?? '').trim();
  const exemptKey = (body.exemptKey ?? '').trim();
  if (!subAccountId || !exemptKey) {
    return NextResponse.json({ error: 'subAccountId y exemptKey requeridos' }, { status: 400 });
  }
  if (!TAG_KEY_SAFE_RE.test(exemptKey)) {
    return NextResponse.json({ error: 'Etiqueta con caracteres no permitidos' }, { status: 400 });
  }

  const contract = await getActiveContract(tenantId);
  if (!contract) {
    return NextResponse.json({ error: 'sin contrato activo' }, { status: 400 });
  }

  const target = contract.keys.find((k) => k.name === exemptKey);
  if (!target) {
    return NextResponse.json(
      { error: `La etiqueta "${exemptKey}" no existe en el contrato` },
      { status: 400 },
    );
  }
  if (!target.isRequired) {
    return NextResponse.json(
      { error: `La etiqueta "${exemptKey}" no es requerida — no hay impacto que estimar` },
      { status: 400 },
    );
  }

  const otherRequiredKeys = contract.keys
    .filter((k) => k.isRequired && k.name !== exemptKey)
    .map((k) => k.name);

  const monthStartISO = dateLit(firstOfMonth());
  const monthEndISO = dateLit(firstOfNextMonthInTenantTz());

  try {
    const delta = await getOverrideCounterfactual({
      subAccountId,
      exemptKey,
      otherRequiredKeys,
      monthStartISO,
      monthEndISO,
    });
    return NextResponse.json({ delta, monthStartISO, monthEndISO });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
