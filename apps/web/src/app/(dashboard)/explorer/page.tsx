import { Suspense } from 'react';
import { ControlBar } from '@/components/explorer/control-bar';
import { FilterPanel } from '@/components/explorer/filter-panel';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ExplorerPage({ searchParams }: PageProps) {
  await searchParams;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Explorer</h1>
      <Suspense fallback={<div className="text-sm">…</div>}>
        <ControlBar />
      </Suspense>
      <div className="flex gap-4">
        <Suspense fallback={<div className="text-sm">…</div>}>
          <FilterPanel />
        </Suspense>
        <div className="bg-card text-muted-foreground flex-1 rounded-md border p-4 text-sm">
          (Gráfico y tabla vienen en siguientes tareas.)
        </div>
      </div>
    </div>
  );
}
