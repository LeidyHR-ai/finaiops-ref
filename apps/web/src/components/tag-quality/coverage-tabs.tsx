'use client';

import { useQueryStates, parseAsString } from 'nuqs';

export type CoverageView = 'by-tag' | 'matrix' | 'compliance';

interface Sub {
  subAccountId: string;
  subAccountName: string;
}

interface Props {
  subs: Sub[];
  hasContract: boolean;
  hasContractValues: boolean;
}

const VIEW_LABELS: Record<CoverageView, string> = {
  'by-tag': 'Por tag',
  matrix: 'Matriz del contrato',
  compliance: 'Compliance',
};

export function CoverageTabs({ subs, hasContract, hasContractValues }: Props) {
  const [{ view, sub }, setState] = useQueryStates(
    {
      view: parseAsString.withDefault('by-tag'),
      sub: parseAsString.withDefault(''),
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
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
      <div className="flex flex-col">
        <label htmlFor="sub-filter" className="text-muted-foreground text-xs">
          Subscription
        </label>
        <select
          id="sub-filter"
          value={sub}
          onChange={(e) => setState({ sub: e.target.value })}
          className="h-8 rounded-lg border px-2 text-sm"
        >
          <option value="">Todas</option>
          {subs.map((s) => (
            <option key={s.subAccountId} value={s.subAccountId}>
              {s.subAccountName}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
