'use client';

import { useEffect, useState } from 'react';
import { useExplorerState } from '@/lib/explorer/use-explorer-state';
import { FILTERABLE_DIMENSIONS } from '@/lib/explorer/focus-columns';
import type { FocusColumn } from '@/lib/explorer/types';

const GROUP_LABELS: Record<FocusColumn['group'], string> = {
  identity: 'Identidad',
  service_region: 'Servicio / región',
  resource: 'Recurso',
  charge: 'Tipo de cargo',
  pricing: 'Precio',
  currency: 'Moneda',
  invoice_provider: 'Factura / proveedor',
  commitment: 'Compromisos',
  sku: 'SKU',
  tags: 'Tags',
  period: '',
  cost: '',
  unit: 'Unidad',
  azure_extension: 'Extensiones Azure',
};

function groupColumns(): Array<{ group: string; cols: FocusColumn[] }> {
  const byGroup = new Map<string, FocusColumn[]>();
  for (const c of FILTERABLE_DIMENSIONS) {
    if (c.nonFilterableInPopover) continue;
    const label = GROUP_LABELS[c.group];
    if (!byGroup.has(label)) byGroup.set(label, []);
    byGroup.get(label)!.push(c);
  }
  return Array.from(byGroup.entries()).map(([group, cols]) => ({ group, cols }));
}

export function AddFilterPopover({ onClose }: { onClose: () => void }) {
  const [state, setState] = useExplorerState();
  const [selectedCol, setSelectedCol] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [values, setValues] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  // tag_value's dropdown se acota a los tag_keys filtrados activamente
  // (scoping contextual — UX más útil cuando hay tag_key filter aplicado).
  const filtersForScoping = selectedCol === 'tag_value' ? state.filters : null;
  const filtersJson = filtersForScoping ? JSON.stringify(filtersForScoping) : '';

  useEffect(() => {
    if (!selectedCol) return;
    const ctl = new AbortController();
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const filtersParam = filtersJson ? `&filters=${encodeURIComponent(filtersJson)}` : '';
        const r = await fetch(
          `/api/explorer/dimensions/${encodeURIComponent(selectedCol)}?q=${encodeURIComponent(query)}${filtersParam}`,
          { signal: ctl.signal },
        );
        const d = (await r.json()) as { values?: string[] };
        if (!cancelled) setValues(d.values ?? []);
      } catch {
        /* aborted or error */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      ctl.abort();
    };
  }, [selectedCol, query, filtersJson]);

  function commit() {
    if (!selectedCol) return;
    const filters = state.filters.filter((f) => f.column !== selectedCol);
    filters.push({ column: selectedCol, values: picked });
    setState({ filters });
    onClose();
  }

  return (
    <div className="bg-background fixed inset-0 z-40 flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <div className="bg-card w-[480px] space-y-3 rounded-lg border p-4">
        <div className="flex justify-between">
          <h4 className="text-sm font-medium">Agregar filtro</h4>
          <button onClick={onClose} className="text-xs">
            Cerrar
          </button>
        </div>
        {!selectedCol && (
          <div className="max-h-80 space-y-3 overflow-auto">
            {groupColumns().map(({ group, cols }) => (
              <div key={group}>
                <div className="text-muted-foreground mb-1 text-xs uppercase">{group}</div>
                <div className="flex flex-wrap gap-1">
                  {cols.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedCol(c.name)}
                      className="hover:bg-accent rounded border px-2 py-1 text-xs"
                    >
                      {c.label ?? c.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {selectedCol && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <strong className="text-sm">
                {FILTERABLE_DIMENSIONS.find((c) => c.name === selectedCol)?.label ?? selectedCol}
              </strong>
              <button type="button" onClick={() => setSelectedCol(null)} className="text-xs">
                ← cambiar
              </button>
            </div>
            <input
              type="text"
              placeholder="Buscar…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded border px-2 py-1 text-sm"
            />
            <div className="max-h-48 overflow-auto rounded border">
              {loading && <div className="p-2 text-xs">Cargando…</div>}
              {!loading &&
                values.map((v) => {
                  const checked = picked.includes(v);
                  return (
                    <label
                      key={v}
                      className="hover:bg-accent flex items-center gap-2 px-2 py-1 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setPicked((prev) =>
                            e.target.checked ? [...prev, v] : prev.filter((p) => p !== v),
                          )
                        }
                      />
                      <span>{v}</span>
                    </label>
                  );
                })}
            </div>
            <button
              type="button"
              onClick={commit}
              disabled={picked.length === 0}
              className="bg-primary text-primary-foreground hover:bg-primary/90 w-full rounded px-3 py-1.5 text-sm disabled:opacity-50"
            >
              Aplicar ({picked.length} {picked.length === 1 ? 'valor' : 'valores'})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
