'use client';

import { useQueryStates, parseAsString } from 'nuqs';

const VIEWS = [
  { value: 'Application_Service', label: 'Application_Service' },
  { value: 'Environment', label: 'Environment' },
];

export function SpendingControls() {
  const [{ view }, setState] = useQueryStates(
    { view: parseAsString.withDefault('Application_Service') },
    { shallow: false },
  );
  return (
    <div className="flex flex-col">
      <label className="text-muted-foreground text-xs">Vista</label>
      <select
        value={view}
        onChange={(e) => setState({ view: e.target.value })}
        className="h-7 rounded border px-2 text-sm"
      >
        {VIEWS.map((v) => (
          <option key={v.value} value={v.value}>
            {v.label}
          </option>
        ))}
      </select>
    </div>
  );
}
