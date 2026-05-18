'use client';

import { useQueryStates, parseAsString } from 'nuqs';

const SEVERITY_OPTIONS = [
  { value: 'high,medium', label: 'Alta + Media (default)' },
  { value: 'high', label: 'Solo Alta' },
  { value: 'medium', label: 'Solo Media' },
  { value: 'low', label: 'Solo Baja' },
  { value: 'high,medium,low', label: 'Todas' },
];

export function AnomaliesControls() {
  const [{ sev }, setState] = useQueryStates(
    { sev: parseAsString.withDefault('high,medium') },
    { shallow: false },
  );
  return (
    <div className="flex flex-col">
      <label className="text-muted-foreground text-xs">Severidad</label>
      <select
        value={sev}
        onChange={(e) => setState({ sev: e.target.value })}
        className="h-7 rounded border px-2 text-sm"
      >
        {SEVERITY_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
