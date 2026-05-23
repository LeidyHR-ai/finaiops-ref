'use client';

import { useQueryStates, parseAsString } from 'nuqs';

/**
 * Stack picker para el area chart de /overview. Mismas 5 dimensiones que
 * /trends — patrón consistente, honra Principle 2 de PRODUCT.md (una vista,
 * tres niveles de zoom). El default 'service_category' preserva lo que el
 * CFO ve hoy: el chart actual ya viene agrupado así.
 *
 * Nota: si en algún momento agregamos más controles a /overview (ej.
 * granularidad), extraer STACK_OPTIONS a un módulo compartido con
 * /trends para evitar drift.
 */
const STACK_OPTIONS = [
  { value: 'service_category', label: 'Service Category' },
  { value: 'service_name', label: 'Service Name' },
  { value: 'sub_account_name', label: 'Subscription' },
  { value: 'region', label: 'Region' },
  { value: 'charge_category', label: 'Charge Category' },
];

export function OverviewControls() {
  const [{ stack }, setState] = useQueryStates(
    {
      stack: parseAsString.withDefault('service_category'),
    },
    { shallow: false },
  );
  return (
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
  );
}
