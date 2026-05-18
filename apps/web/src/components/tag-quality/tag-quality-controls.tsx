'use client';

import { useQueryStates, parseAsString } from 'nuqs';

const TAG_OPTIONS = [
  { value: 'Application_Service', label: 'Application_Service' },
  { value: 'Environment', label: 'Environment' },
];

export function TagQualityControls() {
  const [{ tag }, setState] = useQueryStates(
    { tag: parseAsString.withDefault('Application_Service') },
    { shallow: false },
  );
  return (
    <div className="flex flex-col">
      <label className="text-muted-foreground text-xs">Tag clave</label>
      <select
        value={tag}
        onChange={(e) => setState({ tag: e.target.value })}
        className="h-7 rounded border px-2 text-sm"
      >
        {TAG_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
