import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';
import { isAdminEmail } from '@/lib/auth/is-admin';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { ChatPanelContainer } from '@/components/layout/chat-panel-container';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect('/sign-in');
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
