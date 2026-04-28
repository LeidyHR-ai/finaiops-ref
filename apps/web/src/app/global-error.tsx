'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[global error]', { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <html lang="es">
      <body
        style={{
          display: 'flex',
          minHeight: '100vh',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ maxWidth: 480, padding: 24, textAlign: 'center' }}>
          <h1>Error fatal</h1>
          <p>{error.message}</p>
          <button onClick={reset} style={{ marginTop: 12, padding: '8px 16px' }}>
            Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}
