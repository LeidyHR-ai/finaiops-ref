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
        Subscription
      </label>
      <select
        id="sub-filter-global"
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
  );
}
