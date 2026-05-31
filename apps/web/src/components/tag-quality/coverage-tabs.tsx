'use client';

import { useQueryStates, parseAsString } from 'nuqs';

export type CoverageView = 'by-tag' | 'matrix' | 'compliance';

interface Props {
  hasContract: boolean;
  hasContractValues: boolean;
}

const VIEW_LABELS: Record<CoverageView, string> = {
  'by-tag': 'Por tag',
  matrix: 'Matriz del contrato',
  compliance: 'Compliance',
};

export function CoverageTabs({ hasContract, hasContractValues }: Props) {
  const [{ view }, setState] = useQueryStates(
    {
      view: parseAsString.withDefault('by-tag'),
    },
    { shallow: false },
  );

  const tabs: Array<{ id: CoverageView; disabled: boolean; tooltip?: string }> = [
    { id: 'by-tag', disabled: false },
    {
      id: 'matrix',
      disabled: !hasContract,
      tooltip: !hasContract ? 'Firmá el contrato para ver esta vista.' : undefined,
    },
    {
      id: 'compliance',
      disabled: !hasContractValues,
      tooltip: !hasContractValues
        ? 'El contrato necesita values declarados para esta vista.'
        : undefined,
    },
  ];

  return (
    <div role="tablist" className="flex gap-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={view === t.id}
          disabled={t.disabled}
          title={t.tooltip}
          onClick={() => !t.disabled && setState({ view: t.id })}
          className={
            'h-8 rounded-lg px-3 text-sm transition-colors ' +
            (view === t.id
              ? 'bg-accent text-primary'
              : 'text-muted-foreground hover:bg-muted disabled:opacity-50')
          }
        >
          {VIEW_LABELS[t.id]}
        </button>
      ))}
    </div>
  );
}
