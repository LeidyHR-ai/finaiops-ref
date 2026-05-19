import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';
import { isAdminEmail } from '@/lib/auth/is-admin';
import { isEmailAllowed } from '@/lib/auth/allowlist';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { ChatPanelContainer } from '@/components/layout/chat-panel-container';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user || !session.user.email) redirect('/sign-in');
  // Re-validar allowlist en cada request. signIn callback solo corre al
  // autenticarse — sin esto, un admin revocando a un usuario tendría que
  // esperar a que expire la sesión (7 días) para que la revocación tenga
  // efecto. Validar acá garantiza corte inmediato.
  if (!(await isEmailAllowed(session.user.email))) redirect('/sign-in');
  const isAdmin = isAdminEmail(session.user.email);

  return (
    <div className="flex h-screen flex-col">
      <Topbar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar isAdmin={isAdmin} />
        <main className="flex-1 overflow-auto p-6">{children}</main>
        <ChatPanelContainer />
      </div>
    </div>
  );
}
