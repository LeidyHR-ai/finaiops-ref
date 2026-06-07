'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryStates, parseAsString } from 'nuqs';
import { Button } from '@/components/ui/button';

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

type Status = 'loading' | 'error' | 'ready';

export function CoverageKeyDropdown({ contractKeys, defaultSelected }: Props) {
  const [detected, setDetected] = useState<DetectedTag[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const hasContract = contractKeys.length > 0;
  const initial = hasContract ? '' : (defaultSelected ?? '');
  const [{ key }, setState] = useQueryStates(
    { key: parseAsString.withDefault(initial) },
    { shallow: false },
  );

  // Sprint 6 (M24): state machine explícita loading/error/ready + retry handler.
  // Antes: un solo branch `{!hasContract && detected.length === 0 && <option>Cargando…</option>}`
  // mezclaba loading/empty/fetch-falló en el mismo path.
  const cancelledRef = useRef(false);

  // `fetchDetected` no toca status('loading'): la sync setState dentro de un
  // effect dispara react-hooks/set-state-in-effect. En el mount el initial
  // state ya es 'loading'; el retry handler dispara el setStatus desde un
  // event handler, donde sí es válido.
  const fetchDetected = useCallback(() => {
    fetch('/api/tag-contract/detected-tags')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: { detected?: DetectedTag[] }) => {
        if (cancelledRef.current) return;
        setDetected(data.detected ?? []);
        setStatus('ready');
      })
      .catch(() => {
        if (cancelledRef.current) return;
        setStatus('error');
      });
  }, []);

  const retry = useCallback(() => {
    setStatus('loading');
    fetchDetected();
  }, [fetchDetected]);

  useEffect(() => {
    cancelledRef.current = false;
    fetchDetected();
    return () => {
      cancelledRef.current = true;
    };
  }, [fetchDetected]);

  const canonicalSet = new Set(contractKeys);
  const canonicalDetected = detected.filter((d) => canonicalSet.has(d.tag_key));
  const others = detected.filter((d) => !canonicalSet.has(d.tag_key));

  if (status === 'error') {
    return (
      <div className="flex flex-col">
        <label htmlFor="coverage-key" className="text-muted-foreground text-xs">
          Etiqueta
        </label>
        <p className="text-muted-foreground mt-1 h-8 text-xs leading-8">
          No pudimos detectar etiquetas.{' '}
          <Button type="button" variant="link" size="xs" className="px-0" onClick={retry}>
            Reintentar
          </Button>
        </p>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="flex flex-col">
        <label htmlFor="coverage-key" className="text-muted-foreground text-xs">
          Etiqueta
        </label>
        <select
          id="coverage-key"
          disabled
          aria-busy="true"
          value=""
          onChange={() => {}}
          className="border-input dark:bg-input/30 h-8 rounded-lg border bg-transparent px-2 text-sm opacity-60 outline-none"
        >
          <option value="">Detectando etiquetas…</option>
        </select>
      </div>
    );
  }

  const readyEmptyNoContract = !hasContract && detected.length === 0;

  return (
    <div className="flex flex-col">
      <label htmlFor="coverage-key" className="text-muted-foreground text-xs">
        Etiqueta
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
        {readyEmptyNoContract && <option value="">Sin etiquetas detectadas</option>}
      </select>
    </div>
  );
}
