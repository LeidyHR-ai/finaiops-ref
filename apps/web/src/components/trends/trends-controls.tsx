'use client';

import { useQueryStates, parseAsString } from 'nuqs';

const GRAN_OPTIONS = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
];

const STACK_OPTIONS = [
  { value: 'service_category', label: 'Service Category' },
  { value: 'service_name', label: 'Service Name' },
  { value: 'sub_account_name', label: 'Subscription' },
  { value: 'region', label: 'Region' },
  { value: 'charge_category', label: 'Charge Category' },
];

export function TrendsControls() {
  const [{ gran, stack }, setState] = useQueryStates(
    {
      gran: parseAsString.withDefault('day'),
      stack: parseAsString.withDefault('service_category'),
    },
    { shallow: false },
  );
  return (
    <>
      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Granularidad</label>
        <select
          value={gran}
          onChange={(e) => setState({ gran: e.target.value })}
          className="h-7 rounded border px-2 text-sm"
        >
          {GRAN_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Stack</label>
        <select
          value={stack}
          onChange={(e) => setState({ stack: e.target.value })}
          className="h-7 rounded border px-2 text-sm"
        >
          {STACK_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
