import { Suspense } from 'react';
import { ControlBar } from '@/components/explorer/control-bar';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ExplorerPage({ searchParams }: PageProps) {
  await searchParams; // Satisfy Next.js 16 dynamic params signature
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Explorer</h1>
      <Suspense fallback={<div className="text-sm">Cargando controles…</div>}>
        <ControlBar />
      </Suspense>
    </div>
  );
}
