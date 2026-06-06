import { auth } from '@/lib/auth/config';
import { isAdminEmail } from '@/lib/auth/is-admin';
import { isEmailAllowed } from '@/lib/auth/allowlist';
import { getSessionTenantId } from '@/lib/config/tenant';

/**
 * Verifica que la sesión es válida, el email es admin Y sigue en la allowlist.
 *
 * Adversarial review 2026-06-05 (HIGH server actions bypass): `requireAdmin`
 * histórico solo chequeaba `isAdminEmail` (env-driven). Un admin cuya fila
 * de `allowed_users` fue revocada conservaba acceso completo a server
 * actions hasta que la sesión NextAuth expirara (~7 días).
 *
 * Este helper centraliza el contrato y debe usarse en TODA mutation surface:
 * server actions, API routes con efectos, jobs disparados por admins.
 */
export async function requireAdminAllowed(): Promise<{ email: string; tenantId: string }> {
  const session = await auth();
  const email = session?.user?.email;
  if (!isAdminEmail(email)) throw new Error('Forbidden');
  const allowed = await isEmailAllowed(email!);
  if (!allowed) throw new Error('Forbidden');
  return { email: email!, tenantId: getSessionTenantId(session) };
}
