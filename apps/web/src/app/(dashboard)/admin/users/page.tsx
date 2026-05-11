import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';
import { isAdminEmail } from '@/lib/auth/is-admin';
import {
  listAllowedUsers,
  inviteAllowedUser,
  revokeAllowedUser,
  reactivateAllowedUser,
} from '@/server/actions/allowed-users';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default async function AdminUsersPage() {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
  if (!isAdminEmail(session.user.email)) {
    return (
      <div className="text-muted-foreground p-6 text-sm">
        Necesitás permisos de administrador. Pedile a Juan que te agregue a{' '}
        <code className="font-mono">AUTH_ADMIN_EMAILS</code>.
      </div>
    );
  }

  const users = await listAllowedUsers();
  const dateFmt = new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Usuarios autorizados</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Solo los emails listados acá con estado <strong>approved</strong> pueden iniciar sesión.
        </p>
      </div>

      <section className="bg-card rounded-md border p-4">
        <h2 className="mb-3 text-sm font-medium">Invitar nuevo usuario</h2>
        <form action={inviteAllowedUser} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="text-muted-foreground mb-1 block text-xs">Email</label>
            <Input name="email" type="email" required placeholder="persona@empresa.com" />
          </div>
          <div className="flex-1">
            <label className="text-muted-foreground mb-1 block text-xs">Notas (opcional)</label>
            <Input name="notes" placeholder="Ej: consultor FinOps, hasta dic-2026" />
          </div>
          <Button type="submit">Aprobar acceso</Button>
        </form>
        <p className="text-muted-foreground mt-2 text-xs">
          También debe existir en el tenant Entra ID de TI724. Si es externo, primero lo invitan
          como guest desde Azure AD.
        </p>
      </section>

      <section className="bg-card overflow-hidden rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-xs">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Email</th>
              <th className="px-3 py-2 text-left font-medium">Estado</th>
              <th className="px-3 py-2 text-left font-medium">Invitado por</th>
              <th className="px-3 py-2 text-left font-medium">Fecha</th>
              <th className="px-3 py-2 text-left font-medium">Notas</th>
              <th className="px-3 py-2 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={6} className="text-muted-foreground px-3 py-6 text-center text-xs">
                  Sin usuarios registrados. Cuando alguien intente loguearse y esté en el bootstrap
                  legacy (env var AUTH_ALLOWED_EMAILS), se va a sembrar acá la primera vez.
                </td>
              </tr>
            )}
            {users.map((u) => (
              <tr key={u.email} className="border-t">
                <td className="px-3 py-2 font-mono text-xs">{u.email}</td>
                <td className="px-3 py-2">
                  <span
                    className={
                      u.status === 'approved'
                        ? 'rounded bg-green-100 px-2 py-0.5 text-xs text-green-800'
                        : 'rounded bg-red-100 px-2 py-0.5 text-xs text-red-800'
                    }
                  >
                    {u.status === 'approved' ? 'Aprobado' : 'Revocado'}
                  </span>
                </td>
                <td className="text-muted-foreground px-3 py-2 text-xs">{u.invitedBy ?? '—'}</td>
                <td className="text-muted-foreground px-3 py-2 text-xs">
                  {dateFmt.format(new Date(u.invitedAt))}
                </td>
                <td className="text-muted-foreground px-3 py-2 text-xs">{u.notes ?? '—'}</td>
                <td className="px-3 py-2 text-right">
                  {u.status === 'approved' ? (
                    <form action={revokeAllowedUser} className="inline">
                      <input type="hidden" name="email" value={u.email} />
                      <Button type="submit" variant="ghost" size="sm">
                        Revocar
                      </Button>
                    </form>
                  ) : (
                    <form action={reactivateAllowedUser} className="inline">
                      <input type="hidden" name="email" value={u.email} />
                      <Button type="submit" variant="ghost" size="sm">
                        Reactivar
                      </Button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
