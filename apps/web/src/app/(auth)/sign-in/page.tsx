import Image from 'next/image';
import { signIn } from '@/lib/auth/config';
import { Button } from '@/components/ui/button';

interface SignInPageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const sp = await searchParams;
  return (
    <div className="bg-background flex min-h-screen items-center justify-center p-6">
      <div className="bg-card w-full max-w-sm rounded-xl border p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-3">
          <Image
            src="/brand/ti724-logo-color.png"
            alt="TI724"
            width={180}
            height={54}
            priority
            className="block h-auto w-40 dark:hidden"
          />
          <Image
            src="/brand/ti724-logo-white.png"
            alt="TI724"
            width={180}
            height={54}
            priority
            className="hidden h-auto w-40 dark:block"
          />
          <h1 className="text-foreground text-2xl font-bold tracking-tight">
            FinAiOps <span className="text-muted-foreground font-normal">by</span>{' '}
            <span className="text-primary">TI724</span>
          </h1>
          <p className="text-muted-foreground text-center text-sm">
            Iniciá sesión con tu cuenta Microsoft.
          </p>
        </div>
        {sp.error && (
          <p className="mb-4 text-sm text-red-600">
            Acceso denegado. Tu email no está en la allowlist.
          </p>
        )}
        <form
          action={async () => {
            'use server';
            await signIn('microsoft-entra-id', { redirectTo: '/' });
          }}
        >
          <Button type="submit" className="w-full">
            Continuar con Microsoft
          </Button>
        </form>
      </div>
    </div>
  );
}
