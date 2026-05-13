'use client';

import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';

interface Props {
  rows: Array<Record<string, unknown>>;
  categories: string[];
  currency: string;
}

function fmtCurrency(currency: string) {
  const f = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  });
  return (n: number) => f.format(n);
}

export function ExplorerPivotTable({ rows, categories, currency }: Props) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const fmt = fmtCurrency(currency);

  const cols = useMemo<ColumnDef<Record<string, unknown>>[]>(() => {
    const base: ColumnDef<Record<string, unknown>>[] = [
      { accessorKey: 'period', header: 'Período' },
    ];
    for (const c of categories) {
      base.push({
        accessorKey: c,
        header: c,
        cell: ({ getValue }) => fmt(Number(getValue() ?? 0)),
      });
    }
    base.push({
      accessorKey: 'Total',
      header: 'Total',
      cell: ({ getValue }) => <strong>{fmt(Number(getValue() ?? 0))}</strong>,
    });
    return base;
  }, [categories, currency, fmt]);

  const table = useReactTable({
    data: rows,
    columns: cols,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    initialState: { pagination: { pageSize: 50 } },
  });

  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-medium">Tabla detallada</h3>
      <div className="overflow-auto">
        <table className="w-full text-xs">
          <thead className="text-muted-foreground border-b text-left">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th
                    key={h.id}
                    onClick={h.column.getToggleSortingHandler()}
                    className="cursor-pointer p-2"
                  >
                    {flexRender(h.column.columnDef.header, h.getContext())}
                    {h.column.getIsSorted() === 'asc' && ' ▲'}
                    {h.column.getIsSorted() === 'desc' && ' ▼'}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id} className="border-b">
                {r.getVisibleCells().map((c) => (
                  <td key={c.id} className="p-2 text-right [&:first-child]:text-left">
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span>
          Página {table.getState().pagination.pageIndex + 1} de {table.getPageCount()}
        </span>
        <div className="flex gap-2">
          <button
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            className="rounded border px-2 py-0.5 disabled:opacity-50"
          >
            ‹
          </button>
          <button
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            className="rounded border px-2 py-0.5 disabled:opacity-50"
          >
            ›
          </button>
        </div>
      </div>
    </Card>
  );
}
