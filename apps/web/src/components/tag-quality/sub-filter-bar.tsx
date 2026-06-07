'use client';

import { useQueryStates, parseAsString } from 'nuqs';

interface Sub {
  subAccountId: string;
  subAccountName: string;
}

interface Props {
  subs: Sub[];
}

export function SubFilterBar({ subs }: Props) {
  const [{ sub }, setState] = useQueryStates(
    { sub: parseAsString.withDefault('') },
    { shallow: false },
  );
  return (
    <div className="flex flex-col">
      <label htmlFor="sub-filter-global" className="text-muted-foreground text-xs">
        Suscripción
      </label>
      <select
        id="sub-filter-global"
        value={sub}
        onChange={(e) => setState({ sub: e.target.value })}
        className="border-input dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-lg border bg-transparent px-2 text-sm transition-colors outline-none focus-visible:ring-3"
      >
        <option value="">Todas</option>
        {subs.map((s) => (
          <option key={s.subAccountId} value={s.subAccountId}>
            {s.subAccountName}
          </option>
        ))}
      </select>
    </div>
  );
}
