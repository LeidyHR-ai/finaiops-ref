'use client';

import { LineChartCard } from '@/components/charts/line-chart';
import { BarChartCard } from '@/components/charts/bar-chart';
import { AreaChartCard } from '@/components/charts/area-chart';
import { TreemapCard, type TreemapItem } from '@/components/charts/treemap';

export interface ChartSpec {
  chart_id?: string;
  chart_type: string;
  title: string;
  query_label: string;
  x_field?: string;
  y_fields?: string[];
  formatter?: 'currency' | 'number' | 'percent';
}

export type ChartRow = Record<string, unknown>;

interface ChartBlockProps {
  spec: ChartSpec;
  rows: ChartRow[] | undefined;
}

function formatValue(v: unknown, fmt: 'currency' | 'number' | 'percent'): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v ?? '');
  if (fmt === 'currency')
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(n);
  if (fmt === 'percent') return `${n.toFixed(1)}%`;
  return new Intl.NumberFormat('en-US').format(n);
}

export function ChartBlock({ spec, rows }: ChartBlockProps) {
  const fmt = spec.formatter ?? 'number';

  if (!rows || rows.length === 0) {
    return (
      <div className="text-muted-foreground rounded-md border border-dashed p-3 text-xs">
        {spec.title}: sin datos para renderizar (label “{spec.query_label}”).
      </div>
    );
  }

  const x = spec.x_field;
  const ys = spec.y_fields ?? [];

  switch (spec.chart_type) {
    case 'line':
      if (!x || ys.length === 0) break;
      return (
        <LineChartCard
          title={spec.title}
          data={rows}
          index={x}
          categories={ys}
          formatter={fmt}
          height={240}
        />
      );
    case 'bar':
      if (!x || ys.length === 0) break;
      return (
        <BarChartCard
          title={spec.title}
          data={rows}
          index={x}
          categories={ys}
          formatter={fmt}
          height={240}
        />
      );
    case 'area':
      if (!x || ys.length === 0) break;
      return (
        <AreaChartCard
          title={spec.title}
          data={rows}
          index={x}
          categories={ys}
          formatter={fmt}
          height={240}
        />
      );
    case 'treemap': {
      const nameKey = x ?? 'name';
      const sizeKey = ys[0] ?? 'size';
      const data: TreemapItem[] = rows.map((r) => ({
        name: String(r[nameKey] ?? '—'),
        size: Number(r[sizeKey] ?? 0),
      }));
      return <TreemapCard title={spec.title} data={data} formatter={fmt} height={260} />;
    }
    case 'kpi': {
      const valueKey = ys[0] ?? 'value';
      const first = rows[0];
      const value = first ? first[valueKey] : undefined;
      return (
        <div className="bg-card rounded-md border p-3">
          <p className="text-muted-foreground text-xs">{spec.title}</p>
          <p className="mt-1 text-base font-semibold">{formatValue(value, fmt)}</p>
        </div>
      );
    }
  }

  // Fallback: tabla
  const cols = Object.keys(rows[0] ?? {});
  return (
    <div className="bg-card overflow-hidden rounded-md border">
      <div className="border-b px-3 py-2">
        <p className="text-xs font-medium">{spec.title}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted">
            <tr>
              {cols.map((c) => (
                <th key={c} className="px-2 py-1.5 text-left font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 50).map((r, i) => (
              <tr key={i} className="border-t">
                {cols.map((c) => (
                  <td key={c} className="px-2 py-1.5">
                    {typeof r[c] === 'number' ? formatValue(r[c], fmt) : String(r[c] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 50 && (
          <p className="text-muted-foreground px-3 py-2 text-xs">… {rows.length - 50} filas más</p>
        )}
      </div>
    </div>
  );
}
