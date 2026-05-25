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

// Palancas locales del Explorer (granularidad, métrica, groupBy, export).
// El scope (período + subs) vive en <PageControlBar>, este componente se monta
// dentro de PageControlBar como children.
export function ExplorerControls() {
  const [state, setState] = useExplorerState();
  const sp = useSearchParams();

  function exportUrl(format: 'csv' | 'xlsx') {
    const params = new URLSearchParams(sp ? sp.toString() : '');
    params.set('format', format);
    return `/api/explorer/export?${params.toString()}`;
  }

  return (
    <>
      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Granularidad</label>
        <select
          value={state.gran}
          onChange={(e) => setState({ gran: e.target.value as 'day' | 'week' | 'month' })}
          className="h-7 rounded border px-2 text-sm"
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
          className="h-7 rounded border px-2 text-sm"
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
          className="h-7 rounded border px-2 text-sm"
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
          <optgroup label="── Avanzado (solo usuarios avanzados) ──">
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
    </>
  );
}
