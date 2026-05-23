'use client';

import { useGlobalFilters } from '@/lib/filters/use-global-filters';

type PresetKey =
  | 'last_day'
  | 'last_7'
  | 'current_month'
  | 'last_month'
  | 'last_90'
  | 'last_year'
  | 'custom';

interface Preset {
  key: PresetKey;
  label: string;
}

const PRESETS: Preset[] = [
  { key: 'last_day', label: 'Último día' },
  { key: 'last_7', label: 'Últimos 7 días' },
  { key: 'current_month', label: 'Mes actual' },
  { key: 'last_month', label: 'Mes anterior' },
  { key: 'last_90', label: 'Últimos 90 días' },
  { key: 'last_year', label: 'Último año' },
];

function rangeFor(key: PresetKey): { from: Date; to: Date } {
  const today = new Date();
  // Upper bound de TODOS los presets que terminan "hoy" se corre a AYER
  // (D-1). Azure Cost Management produce D-0 progresivamente durante 12h
  // post-cierre — incluir hoy en una gráfica diaria dibujaba una caída
  // visual engañosa en la última barra. `last_month` no se ve afectado
  // (su rango siempre termina en el último día del mes anterior).
  const utcYesterday = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1),
  );
  if (key === 'last_day') {
    // "Último día" = ayer (1 día, no rango). from = to = ayer.
    return { from: utcYesterday, to: utcYesterday };
  }
  if (key === 'last_7') {
    const from = new Date(utcYesterday.getTime() - 6 * 86_400_000);
    return { from, to: utcYesterday };
  }
  if (key === 'current_month') {
    return {
      from: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)),
      to: utcYesterday,
    };
  }
  if (key === 'last_month') {
    return {
      from: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)),
      to: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0)),
    };
  }
  if (key === 'last_90') {
    const from = new Date(utcYesterday.getTime() - 89 * 86_400_000);
    return { from, to: utcYesterday };
  }
  // last_year — trailing 365 días terminando ayer.
  const from = new Date(utcYesterday.getTime() - 364 * 86_400_000);
  return { from, to: utcYesterday };
}

function detectPreset(from: Date | null, to: Date | null): PresetKey {
  // URL sin ?from/?to → server defaultea a "Mes actual"; el dropdown
  // refleja ese default para no quedar vacío al cargar la página.
  if (!from && !to) return 'current_month';
  if (!from || !to) return 'custom';
  for (const p of PRESETS) {
    const r = rangeFor(p.key);
    if (
      r.from.toISOString().slice(0, 10) === from.toISOString().slice(0, 10) &&
      r.to.toISOString().slice(0, 10) === to.toISOString().slice(0, 10)
    ) {
      return p.key;
    }
  }
  return 'custom';
}

function toInputValue(d: Date | null): string {
  return d ? d.toISOString().slice(0, 10) : '';
}

function fromInputValue(s: string): Date | null {
  if (!s) return null;
  const d = new Date(s + 'T00:00:00.000Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

export function DateRangeInline() {
  const [filters, setFilters] = useGlobalFilters();
  const current = detectPreset(filters.from, filters.to);

  return (
    <div className="flex items-end gap-2">
      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Período</label>
        <select
          value={current === 'custom' ? '' : current}
          onChange={(e) => {
            const v = e.target.value;
            if (!v) return;
            const { from, to } = rangeFor(v as PresetKey);
            setFilters({ from, to });
          }}
          className="h-7 rounded border px-2 text-xs"
        >
          <option value="" disabled hidden>
            —
          </option>
          {PRESETS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Desde</label>
        <input
          type="date"
          value={toInputValue(filters.from)}
          onChange={(e) => setFilters({ from: fromInputValue(e.target.value) })}
          className="h-7 rounded border px-2 text-xs"
        />
      </div>
      <div className="flex flex-col">
        <label className="text-muted-foreground text-xs">Hasta</label>
        <input
          type="date"
          value={toInputValue(filters.to)}
          onChange={(e) => setFilters({ to: fromInputValue(e.target.value) })}
          className="h-7 rounded border px-2 text-xs"
        />
      </div>
    </div>
  );
}
