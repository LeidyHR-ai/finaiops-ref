// apps/web/src/app/(dashboard)/tag-quality/coverage/_components/coverage-view-toggle.tsx
'use client';

import { useQueryState } from 'nuqs';

type View = 'explorer' | 'evolution';

interface Props {
  current: View;
}

export function CoverageViewToggle({ current }: Props) {
  const [, setView] = useQueryState('view', { shallow: false });

  const setExplorer = () => setView(null);
  const setEvolution = () => setView('evolution');

  const baseBtn = 'px-3 py-1.5 text-sm font-medium rounded-md transition-colors';
  const active = 'bg-primary text-primary-foreground shadow-sm';
  const inactive =
    'bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground';

  return (
    <div
      role="tablist"
      aria-label="Vista de cobertura"
      className="inline-flex items-center gap-1 rounded-lg border bg-card p-1"
    >
      <button
        role="tab"
        aria-selected={current === 'explorer'}
        onClick={setExplorer}
        className={`${baseBtn} ${current === 'explorer' ? active : inactive}`}
      >
        Explorador
      </button>
      <button
        role="tab"
        aria-selected={current === 'evolution'}
        onClick={setEvolution}
        className={`${baseBtn} ${current === 'evolution' ? active : inactive}`}
      >
        Evolución
      </button>
    </div>
  );
}
