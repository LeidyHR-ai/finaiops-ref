import { signIn } from '@/lib/auth/config';
import { Button } from '@/components/ui/button';

interface SignInPageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const sp = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-sm rounded-lg border p-8 shadow">
        <h1 className="mb-2 text-2xl font-semibold">FinAiOps</h1>
        <p className="text-muted-foreground mb-6 text-sm">Iniciá sesión con tu cuenta Microsoft.</p>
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
