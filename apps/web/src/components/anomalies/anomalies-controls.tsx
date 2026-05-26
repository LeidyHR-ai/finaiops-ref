'use client';

import { useQueryStates, parseAsString } from 'nuqs';

// "Score de desvío" mide qué tan raro es el costo del día respecto al baseline
// de 30 días (basado en |z-score|: alto ≥4, medio 3–4, bajo <3). NO mide el
// impacto en plata — esa columna se llama "Impacto" y es la que ordena la
// tabla por default. Por eso el filtro default es "Todos" (no escondemos los
// scores bajos; quedan al fondo por sí solos al ordenar por impacto).
const SCORE_OPTIONS = [
  { value: '', label: 'Todos los scores (default)' },
  { value: 'high', label: 'Solo Alto' },
  { value: 'medium', label: 'Solo Medio' },
  { value: 'low', label: 'Solo Bajo' },
  { value: 'high,medium', label: 'Alto + Medio' },
];

export function AnomaliesControls() {
  const [{ sev }, setState] = useQueryStates(
    { sev: parseAsString.withDefault('') },
    { shallow: false },
  );
  return (
    <div className="flex flex-col">
      <label className="text-muted-foreground text-xs">Score de desvío</label>
      <select
        value={sev}
        onChange={(e) => setState({ sev: e.target.value })}
        className="h-7 rounded border px-2 text-sm"
      >
        {SCORE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
