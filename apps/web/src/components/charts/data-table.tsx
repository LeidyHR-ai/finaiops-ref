'use client';

import type { ReactNode } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card } from '@/components/ui/card';

// Cells are ReactNode (no function callback) so server components can
// pre-render JSX (e.g. Next Link) and pass it as data. Functions can't
// cross the RSC boundary into a client component.
export interface ColumnDef<T> {
  key: keyof T & string;
  header: string;
  align?: 'left' | 'right';
}

export interface DataTableCardProps<T> {
  title: string;
  data: T[];
  columns: ColumnDef<T>[];
}

export function DataTableCard<T>({ title, data, columns }: DataTableCardProps<T>) {
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c.key} className={c.align === 'right' ? 'text-right' : ''}>
                {c.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-muted-foreground text-center">
                Sin datos.
              </TableCell>
            </TableRow>
          ) : (
            data.map((row, i) => (
              <TableRow key={i}>
                {columns.map((c) => (
                  <TableCell
                    key={c.key}
                    className={c.align === 'right' ? 'text-right tabular-nums' : ''}
                  >
                    {(row[c.key] as ReactNode) ?? ''}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Card>
  );
}
