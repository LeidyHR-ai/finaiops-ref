'use client';

import { useEffect, useState } from 'react';
import { useQueryStates, parseAsString } from 'nuqs';

interface Props {
  contractKeys: string[]; // names of canonical keys in active contract
  /**
   * Key a usar como default cuando NO hay contrato y NO viene `?key=` en URL.
   * El server-side resuelve `metrics.defaultExplorerKey` (top costo); el
   * dropdown la usa para arrancar mostrando la misma key que la card.
   * Con contrato el default del dropdown es "" (agregado del contrato).
   */
  defaultSelected?: string;
}

interface DetectedTag {
  tag_key: string;
  total_cost: number;
  values_count: number;
}

export function CoverageKeyDropdown({ contractKeys, defaultSelected }: Props) {
  const [detected, setDetected] = useState<DetectedTag[]>([]);
  const hasContract = contractKeys.length > 0;
  const initial = hasContract ? '' : (defaultSelected ?? '');
  const [{ key }, setState] = useQueryStates(
    { key: parseAsString.withDefault(initial) },
    { shallow: false },
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/tag-contract/detected-tags')
      .then((r) => r.json())
      .then((data: { detected?: DetectedTag[] }) => {
        if (cancelled) return;
        setDetected(data.detected ?? []);
      })
      .catch(() => {
        if (!cancelled) setDetected([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const canonicalSet = new Set(contractKeys);
  const canonicalDetected = detected.filter((d) => canonicalSet.has(d.tag_key));
  const others = detected.filter((d) => !canonicalSet.has(d.tag_key));

  return (
    <div className="flex flex-col">
      <label htmlFor="coverage-key" className="text-muted-foreground text-xs">
        Tag clave
      </label>
      <select
        id="coverage-key"
        value={key}
        onChange={(e) => setState({ key: e.target.value })}
        className="border-input dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-lg border bg-transparent px-2 text-sm transition-colors outline-none focus-visible:ring-3"
      >
        {hasContract && <option value="">Cobertura del contrato (agregado)</option>}
        {canonicalDetected.length > 0 && (
          <optgroup label="Canónicas del contrato">
            {canonicalDetected.map((d) => (
              <option key={d.tag_key} value={d.tag_key}>
                {d.tag_key} · CANÓNICA
              </option>
            ))}
          </optgroup>
        )}
        {others.length > 0 && (
          <optgroup label="Otras detectadas">
            {others.map((d) => (
              <option key={d.tag_key} value={d.tag_key}>
                {d.tag_key}
              </option>
            ))}
          </optgroup>
        )}
        {!hasContract && detected.length === 0 && <option value="">Cargando…</option>}
      </select>
    </div>
  );
}
