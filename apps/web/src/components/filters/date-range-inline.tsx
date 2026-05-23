'use client';

import { useGlobalFilters } from '@/lib/filters/use-global-filters';
import {
  daysAgoInTenantTz,
  endOfYesterdayInTenantTz,
  firstOfMonthInTenantTz,
  lastDayOfMonthInTenantTz,
} from '@/lib/util/sql-dates';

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
  // TODOS los rangos se calculan en hora del tenant (America/Bogota default).
  // Si calculáramos en UTC, un usuario en Bogota a las 20:00 local (= 01:00
  // UTC siguiente día) recibiría "yesterday UTC" que para él es HOY local,
  // y el chart dibujaría la caída a cero del D-0 in-progress.
  const yesterday = endOfYesterdayInTenantTz();
  if (key === 'last_day') {
    // "Último día" = ayer (1 día, no rango). from = to = ayer.
    return { from: yesterday, to: yesterday };
  }
  if (key === 'last_7') {
    // 7 días terminando ayer: ayer + 6 anteriores.
    return { from: daysAgoInTenantTz(7), to: yesterday };
  }
  if (key === 'current_month') {
    return { from: firstOfMonthInTenantTz(), to: yesterday };
  }
  if (key === 'last_month') {
    // Primer día del mes anterior → último día del mes anterior. Independiente
    // de "hoy" después de derivar el mes actual en tenant tz.
    const firstOfThis = firstOfMonthInTenantTz();
    const lastOfPrev = new Date(firstOfThis.getTime() - 86_400_000);
    const firstOfPrev = new Date(
      Date.UTC(lastOfPrev.getUTCFullYear(), lastOfPrev.getUTCMonth(), 1),
    );
    return { from: firstOfPrev, to: lastOfPrev };
  }
  if (key === 'last_90') {
    return { from: daysAgoInTenantTz(90), to: yesterday };
  }
  // last_year — trailing 365 días terminando ayer.
  return { from: daysAgoInTenantTz(365), to: yesterday };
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
