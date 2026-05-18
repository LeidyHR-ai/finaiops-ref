import Image from 'next/image';
import { auth, signOut } from '@/lib/auth/config';
import { Button } from '@/components/ui/button';
import { GlobalFiltersBarConditional } from '@/components/filters/global-filters-bar-conditional';
import { ThemeToggle } from '@/components/layout/theme-toggle';

export async function Topbar() {
  const session = await auth();
  return (
    <header className="bg-background flex h-14 items-center gap-4 border-b px-6">
      <div className="flex items-center gap-2">
        <Image
          src="/brand/ti724-isotype-color.png"
          alt=""
          width={32}
          height={32}
          priority
          className="block size-8 dark:hidden"
        />
        <Image
          src="/brand/ti724-isotype-white.png"
          alt=""
          width={32}
          height={32}
          priority
          className="hidden size-8 dark:block"
        />
        <span className="text-foreground font-semibold tracking-tight">
          FinAiOps <span className="text-muted-foreground font-normal">by</span>{' '}
          <span className="text-primary">TI724</span>
        </span>
      </div>
      <div className="flex-1">
        <GlobalFiltersBarConditional />
      </div>
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <span className="text-muted-foreground hidden text-sm md:inline">
          {session?.user?.email}
        </span>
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
