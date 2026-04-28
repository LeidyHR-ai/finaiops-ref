import { auth, signOut } from '@/lib/auth/config';
import { Button } from '@/components/ui/button';
import { GlobalFiltersBar } from '@/components/filters/global-filters-bar';

export async function Topbar() {
  const session = await auth();
  return (
    <header className="flex h-14 items-center gap-4 border-b px-6">
      <div className="font-semibold">FinAiOps</div>
      <div className="flex-1">
        <GlobalFiltersBar />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground text-sm">{session?.user?.email}</span>
        <form
          action={async () => {
            'use server';
            await signOut({ redirectTo: '/sign-in' });
          }}
        >
          <Button type="submit" variant="ghost" size="sm">
            Salir
          </Button>
        </form>
      </div>
    </header>
  );
}
