'use client';

import { useSearchParams } from 'next/navigation';
import { useExplorerState } from '@/lib/explorer/use-explorer-state';
import { CATEGORICAL_COLUMNS } from '@/lib/explorer/focus-columns';

const PRESETS = [
  { label: 'Últimos 7 días', days: 7 },
  { label: 'Últimos 30 días', days: 30 },
  { label: 'Últimos 90 días', days: 90 },
];

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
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
    setState({ from: isoDay(from), to: isoDay(to) });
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
            value={state.from}
            onChange={(e) => setState({ from: e.target.value })}
            className="rounded border px-2 py-1 text-xs"
          />
          <input
            type="date"
            value={state.to}
            onChange={(e) => setState({ to: e.target.value })}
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
          {CATEGORICAL_COLUMNS.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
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
