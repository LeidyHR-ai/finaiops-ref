'use client';

import { useEffect, useMemo, useState } from 'react';
import type { InventoryChipId, InventoryFilters, InventoryRow } from '@/lib/inventory/types';
import {
  applyFilters,
  getTopCostIds,
  isNewThisMonth,
  isOverOneYear,
  isStoppedPaying,
  isUntagged,
} from '@/lib/inventory/filters';
import InventoryDrillDown from './inventory-drill-down';
import FilterChips from './filter-chips';

type InventoryTableProps = {
  rows: InventoryRow[];
};

const PAGE_SIZE = 50;

function isAliveAndHealthy(state: string | null): boolean {
  if (!state) return false;
  const lower = state.toLowerCase();
  return lower.includes('running') || lower.includes('ready') || lower.includes('succeeded');
}

function isStoppedOrDeallocated(state: string | null): boolean {
  if (!state) return false;
  const lower = state.toLowerCase();
  return lower.includes('stopped') || lower.includes('deallocated');
}

function formatDate(date: Date | null): string {
  if (!date) return '—';
  return date.toISOString().slice(0, 10);
}

function formatAge(row: InventoryRow): string {
  if (row.ageDays == null) return '—';
  if (!row.stillExists) return `vivió ${row.ageDays}d`;
  return `${row.ageDays}d`;
}

function buildCsv(rows: InventoryRow[]): string {
  const headers = [
    'Nombre',
    'Tipo',
    'Categoría',
    'SKU',
    'Subscription',
    'Resource Group',
    'Region',
    'Estado',
    'Creado',
    'Edad (días)',
    'MTD (USD)',
    'Mes anterior (USD)',
    'TCO (USD)',
    'App',
    'Environment',
    'Resource ID',
    'Existe',
  ];
  const escape = (raw: string | number | null | undefined): string => {
    if (raw == null) return '';
    const s = String(raw);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.name,
        r.typeFriendly ?? r.type,
        r.serviceCategory ?? '',
        r.sku ?? '',
        r.subscriptionName,
        r.resourceGroup,
        r.location ?? '',
        r.state ?? '',
        r.createdAt ? r.createdAt.toISOString() : '',
        r.ageDays ?? '',
        r.mtdCost,
        r.prevMonthCost,
        r.tcoCost,
        r.appTag ?? '',
        r.envTag ?? '',
        r.resourceId,
        r.stillExists ? 'sí' : 'no',
      ]
        .map(escape)
        .join(','),
    );
  }
  return lines.join('\n');
}

function downloadCsv(rows: InventoryRow[]): void {
  const csv = buildCsv(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `inventario-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

// formatCurrency vive dentro del componente porque el React Compiler de Next 16
// no logra probar la pureza de Intl.NumberFormat (que es de facto pura, pero su
// análisis estático no lo verifica). Al estar inline como arrow en el body del
// componente, sigue el patrón ya validado en overview/page.tsx (commit ba4b7d9).
function InventoryTable({ rows }: InventoryTableProps) {
  const formatCurrency = (value: number): string => {
    const useWhole = Math.abs(value) >= 1000;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: useWhole ? 0 : 2,
      maximumFractionDigits: useWhole ? 0 : 2,
    }).format(value);
  };

  // El filtro de subs es global (PageControlBar arriba) — el server ya pre-filtra
  // los rows segun filters.subs. Acá solo manejamos la dimensión service category
  // local + chips + search.
  const [serviceCategory, setServiceCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [chips, setChips] = useState<InventoryChipId[]>([]);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const serviceCategoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.serviceCategory) set.add(r.serviceCategory);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filters: InventoryFilters = useMemo(
    () => ({ serviceCategory, search, chips }),
    [serviceCategory, search, chips],
  );

  const filteredRows = useMemo(() => applyFilters(rows, filters), [rows, filters]);

  const chipCounts = useMemo(() => {
    const topIds = getTopCostIds(rows, 10);
    return {
      all: rows.length,
      untagged: rows.filter(isUntagged).length,
      'stopped-paying': rows.filter(isStoppedPaying).length,
      'over-year': rows.filter((r) => isOverOneYear(r)).length,
      'new-this-month': rows.filter((r) => isNewThisMonth(r)).length,
      'top-cost': topIds.size,
    };
  }, [rows]);

  // Reset page when filters change. Patrón "deriving state from props" de React 19
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes):
  // setState durante el render guardado por una comparación de estado previa. Evita
  // el rule set-state-in-effect del react-hooks v6+.
  const filterKey = `${serviceCategory ?? ''}|${search}|${[...chips].sort().join(',')}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (lastFilterKey !== filterKey) {
    setLastFilterKey(filterKey);
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, filteredRows.length);
  const pageRows = filteredRows.slice(startIndex, endIndex);

  const selectedRow = useMemo(
    () => (selectedId ? (filteredRows.find((r) => r.resourceId === selectedId) ?? null) : null),
    [selectedId, filteredRows],
  );

  const selectedIndex = useMemo(
    () => (selectedId ? filteredRows.findIndex((r) => r.resourceId === selectedId) : -1),
    [selectedId, filteredRows],
  );

  const handleClose = () => setSelectedId(null);
  const handlePrev = () => {
    if (selectedIndex > 0) {
      setSelectedId(filteredRows[selectedIndex - 1]!.resourceId);
    }
  };
  const handleNext = () => {
    if (selectedIndex >= 0 && selectedIndex < filteredRows.length - 1) {
      setSelectedId(filteredRows[selectedIndex + 1]!.resourceId);
    }
  };

  // Keyboard navigation
  useEffect(() => {
    if (!selectedRow) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleClose();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        handlePrev();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRow, selectedIndex, filteredRows]);

  const toggleChip = (id: InventoryChipId) => {
    if (id === 'all') {
      setChips([]);
      return;
    }
    setChips((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const clearAllFilters = () => {
    setServiceCategory(null);
    setSearch('');
    setChips([]);
  };

  // Pagination buttons (compact: first, current ± 2, last)
  const pageNumbers = useMemo(() => {
    const result: (number | 'ellipsis')[] = [];
    const push = (n: number | 'ellipsis') => {
      if (result[result.length - 1] !== n) result.push(n);
    };
    const window = 2;
    push(1);
    for (let i = currentPage - window; i <= currentPage + window; i++) {
      if (i > 1 && i < totalPages) {
        if (i === currentPage - window && i > 2) push('ellipsis');
        push(i);
        if (i === currentPage + window && i < totalPages - 1) push('ellipsis');
      }
    }
    if (totalPages > 1) push(totalPages);
    return result;
  }, [currentPage, totalPages]);

  // Empty: zero rows at all
  if (rows.length === 0) {
    return (
      <div className="text-muted-foreground py-12 text-center">
        Sin inventario sincronizado todavía. El sync corre cada 2 horas.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter bar (subscription filter vive en el PageControlBar global) */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={serviceCategory ?? ''}
          onChange={(e) => setServiceCategory(e.target.value || null)}
          className="border-border bg-card h-9 rounded-md border px-2 text-sm"
          aria-label="Filtrar por categoría de servicio"
        >
          <option value="">Todas las categorías</option>
          {serviceCategoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre, Resource Group, ResourceId..."
          className="border-border bg-card h-9 min-w-[280px] flex-1 rounded-md border px-3 text-sm"
          aria-label="Buscar"
        />

        <button
          type="button"
          disabled
          className="border-border bg-card text-muted-foreground h-9 cursor-not-allowed rounded-md border px-3 text-sm"
          title="Disponible en próxima versión"
        >
          Columnas
        </button>

        <button
          type="button"
          onClick={() => downloadCsv(filteredRows)}
          className="border-border bg-card hover:bg-muted/30 h-9 rounded-md border px-3 text-sm"
        >
          Exportar CSV
        </button>
      </div>

      {/* Chips bar */}
      <FilterChips
        counts={chipCounts}
        selected={chips}
        totalCount={rows.length}
        onToggle={toggleChip}
        onClear={() => setChips([])}
      />

      {/* Empty filtered */}
      {filteredRows.length === 0 ? (
        <div className="text-muted-foreground py-12 text-center">
          Sin resultados.{' '}
          <button
            type="button"
            onClick={clearAllFilters}
            className="hover:text-foreground underline"
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        <>
          {/* Table */}
          <div className="border-border overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[1100px] text-sm">
              <thead>
                <tr className="border-border border-b">
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    Nombre
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    Tipo
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    Categoría
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    SKU
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    Subscription
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    RG
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    Region
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    Estado
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    Creado
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-right text-xs font-medium tracking-wide uppercase">
                    Edad
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-right text-xs font-medium tracking-wide uppercase">
                    $ MTD
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-right text-xs font-medium tracking-wide uppercase">
                    $ Mes ant.
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-right text-xs font-medium tracking-wide uppercase">
                    $ TCO
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    App
                  </th>
                  <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium tracking-wide uppercase">
                    Env
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => {
                  const isDeleted = !row.stillExists;
                  const rowState = row.state ?? row.powerState ?? null;
                  const healthy = isAliveAndHealthy(rowState);
                  const stopped = isStoppedOrDeallocated(rowState);
                  return (
                    <tr
                      key={row.resourceId}
                      onClick={() => setSelectedId(row.resourceId)}
                      className={`border-border hover:bg-muted/30 cursor-pointer border-b ${
                        isDeleted ? 'opacity-50' : ''
                      }`}
                    >
                      <td className={`px-3 py-2 font-mono ${isDeleted ? 'line-through' : ''}`}>
                        {row.name}
                      </td>
                      <td className="px-3 py-2">{row.typeFriendly ?? row.type}</td>
                      <td className="px-3 py-2">{row.serviceCategory ?? '—'}</td>
                      <td className="px-3 py-2 font-mono">{row.sku ?? '—'}</td>
                      <td className="px-3 py-2">{row.subscriptionName}</td>
                      <td className="px-3 py-2 font-mono">{row.resourceGroup}</td>
                      <td className="px-3 py-2">{row.location ?? '—'}</td>
                      <td className="px-3 py-2">
                        {isDeleted ? (
                          <span className="border-border bg-muted/30 text-muted-foreground inline-flex items-center rounded-md border px-2 py-0.5 text-xs">
                            eliminado
                          </span>
                        ) : healthy ? (
                          <span className="text-emerald-600">{rowState ?? 'running'}</span>
                        ) : stopped ? (
                          <span className="space-x-2">
                            <span>stopped</span>
                            {row.mtdCost > 0 ? (
                              <span className="text-xs text-red-600">
                                paga {formatCurrency(row.mtdCost)}/mes
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span>{rowState ?? '—'}</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {formatDate(row.createdAt)}
                        {row.createdAtSource === 'billing' && (
                          <span
                            className="text-muted-foreground ml-0.5"
                            title="Aproximada — fecha de creación no expuesta por Azure Resource Graph; mostrando primera factura registrada en silver_focus_cost."
                          >
                            *
                          </span>
                        )}
                        {row.createdAtSource === 'tracked-since' && (
                          <span
                            className="text-muted-foreground ml-0.5"
                            title="Sin fecha de creación verificable. Tracked desde la primera detección del sync. El recurso probablemente sea más antiguo."
                          >
                            *
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatAge(row)}
                        {row.createdAtSource === 'billing' && row.ageDays != null && (
                          <span
                            className="text-muted-foreground ml-0.5"
                            title="Aproximada — calculada desde la primera factura, no desde la creación real."
                          >
                            *
                          </span>
                        )}
                        {row.createdAtSource === 'tracked-since' && row.ageDays != null && (
                          <span
                            className="text-muted-foreground ml-0.5"
                            title="Aproximada — calculada desde la primera detección del sync; el recurso probablemente sea más antiguo."
                          >
                            *
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {isDeleted ? '$0' : formatCurrency(row.mtdCost)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {isDeleted ? '$0' : formatCurrency(row.prevMonthCost)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatCurrency(row.tcoCost)}
                      </td>
                      <td className="px-3 py-2">
                        {row.appTag ? (
                          row.appTag
                        ) : (
                          <span className="font-medium text-red-600">— sin tag</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {row.envTag ? (
                          row.envTag
                        ) : (
                          <span className="font-medium text-red-600">— sin tag</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              Mostrando <span className="font-mono tabular-nums">{startIndex + 1}</span>–
              <span className="font-mono tabular-nums">{endIndex}</span> de{' '}
              <span className="font-mono tabular-nums">{filteredRows.length}</span> · click en fila
              para detalle
            </span>
            {totalPages > 1 ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="border-border bg-card hover:bg-muted/30 h-8 rounded-md border px-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Anterior
                </button>
                {pageNumbers.map((n, idx) =>
                  n === 'ellipsis' ? (
                    <span key={`ellipsis-${idx}`} className="text-muted-foreground px-2">
                      …
                    </span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPage(n)}
                      className={`h-8 min-w-[2rem] rounded-md border px-2 font-mono text-sm tabular-nums ${
                        n === currentPage
                          ? 'border-foreground/20 bg-muted/50'
                          : 'border-border bg-card hover:bg-muted/30'
                      }`}
                    >
                      {n}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="border-border bg-card hover:bg-muted/30 h-8 rounded-md border px-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Siguiente
                </button>
              </div>
            ) : null}
          </div>
        </>
      )}

      {selectedRow ? (
        <InventoryDrillDown
          row={selectedRow}
          onClose={handleClose}
          onPrev={handlePrev}
          onNext={handleNext}
        />
      ) : null}
    </div>
  );
}

export default InventoryTable;
