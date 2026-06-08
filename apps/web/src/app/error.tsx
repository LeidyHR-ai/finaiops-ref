'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[client error]', { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="max-w-md rounded-lg border p-8 text-center">
        <h2 className="mb-2 text-base font-semibold">Algo salió mal</h2>
        <p className="text-muted-foreground mb-4 text-sm">{error.message}</p>
        <Button onClick={reset}>Reintentar</Button>
      </div>
    </div>
  );
}
