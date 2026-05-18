'use client';

import { useSearchParams } from 'next/navigation';
import { useExplorerState } from '@/lib/explorer/use-explorer-state';
import { MAIN_GROUPBY_DIMENSIONS, ADVANCED_GROUPBY_DIMENSIONS } from '@/lib/explorer/focus-columns';
import type { FocusColumn } from '@/lib/explorer/types';

const GROUPBY_HEADINGS: Record<FocusColumn['group'], string> = {
  identity: 'Identidad',
  service_region: 'Servicio / región',
  resource: 'Recurso',
  charge: 'Tipo de cargo',
  pricing: 'Precio',
  unit: 'Unidad',
  currency: 'Moneda',
  invoice_provider: 'Factura / proveedor',
  commitment: 'Compromisos',
  sku: 'SKU',
  tags: 'Tags',
  azure_extension: 'Extensiones Azure',
  period: '',
  cost: '',
};

function groupForOptgroup(cols: typeof MAIN_GROUPBY_DIMENSIONS) {
  const order: FocusColumn['group'][] = [
    'identity',
    'service_region',
    'resource',
    'charge',
    'pricing',
    'unit',
    'currency',
    'invoice_provider',
    'commitment',
    'sku',
    'tags',
    'azure_extension',
  ];
  const byGroup = new Map<FocusColumn['group'], FocusColumn[]>();
  for (const c of cols) {
    if (!byGroup.has(c.group)) byGroup.set(c.group, []);
    byGroup.get(c.group)!.push(c);
  }
  return order
    .filter((g) => byGroup.has(g))
    .map((g) => ({ label: GROUPBY_HEADINGS[g], cols: byGroup.get(g)! }));
}

const PRESETS = [
  { label: 'Últimos 7 días', days: 7 },
  { label: 'Últimos 30 días', days: 30 },
  { label: 'Últimos 90 días', days: 90 },
];

function toInputValue(d: Date | null): string {
  if (!d) return '';
  return d.toISOString().slice(0, 10);
}

function fromInputValue(s: string): Date | null {
  if (!s) return null;
  // Anchor to UTC midnight so the day the user picked matches the SQL filter.
  const d = new Date(s + 'T00:00:00.000Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

export function ControlBar() {
  const [state, setState] = useExplorerState();
  const sp = useSearchParams();

  function exportUrl(format: 'csv' | 'xlsx') {
    const params = new URLSearchParams(sp ? sp.toString() : '');
    params.set('format', format);
    return `/api/explorer/export?${params.toString()}`;
  }

  function applyPreset(days: number) {
    const to = new Date();
    const from = new Date(to.getTime() - days * 86_400_000);
    setState({ from, to });
  }

  return (
    <div className="bg-card flex flex-wrap items-end gap-3 rounded-md border p-3">
      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Rango</label>
        <div className="flex gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.days}
              type="button"
              onClick={() => applyPreset(p.days)}
              className="hover:bg-accent rounded border px-2 py-1 text-xs"
            >
              {p.label}
            </button>
          ))}
          <input
            type="date"
            value={toInputValue(state.from)}
            onChange={(e) => setState({ from: fromInputValue(e.target.value) })}
            className="rounded border px-2 py-1 text-xs"
          />
          <input
            type="date"
            value={toInputValue(state.to)}
            onChange={(e) => setState({ to: fromInputValue(e.target.value) })}
            className="rounded border px-2 py-1 text-xs"
          />
        </div>
      </div>

      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Granularidad</label>
        <select
          value={state.gran}
          onChange={(e) => setState({ gran: e.target.value as 'day' | 'week' | 'month' })}
          className="rounded border px-2 py-1 text-sm"
        >
          <option value="day">Día</option>
          <option value="week">Semana</option>
          <option value="month">Mes</option>
        </select>
      </div>

      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Métrica</label>
        <select
          value={state.metric}
          onChange={(e) => setState({ metric: e.target.value as 'EffectiveCost' | 'BilledCost' })}
          className="rounded border px-2 py-1 text-sm"
        >
          <option value="EffectiveCost">EffectiveCost</option>
          <option value="BilledCost">BilledCost</option>
        </select>
      </div>

      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Agrupar por</label>
        <select
          value={state.gb}
          onChange={(e) => setState({ gb: e.target.value })}
          className="rounded border px-2 py-1 text-sm"
        >
          <option value="">(ninguno)</option>
          {groupForOptgroup(MAIN_GROUPBY_DIMENSIONS).map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.cols.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.label ?? c.name}
                </option>
              ))}
            </optgroup>
          ))}
          <optgroup label="── Avanzado (advanced users only) ──">
            {ADVANCED_GROUPBY_DIMENSIONS.map((c) => (
              <option key={c.name} value={c.name}>
                {c.label ?? c.name}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      <div className="ml-auto flex gap-2">
        <a href={exportUrl('csv')} className="hover:bg-accent rounded border px-2 py-1 text-xs">
          ⤓ CSV
        </a>
        <a href={exportUrl('xlsx')} className="hover:bg-accent rounded border px-2 py-1 text-xs">
          ⤓ Excel
        </a>
      </div>
    </div>
  );
}
