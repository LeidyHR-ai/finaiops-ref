// apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx
'use client';

import { useState, useTransition } from 'react';
import { useQueryStates, parseAsString } from 'nuqs';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Card } from '@/components/ui/card';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { ToggleableLegend } from '@/components/charts/toggleable-legend';
import { CoverageKeyDropdown } from '@/components/tag-quality/coverage-key-dropdown';
import type { EvolutionResult } from '@/server/services/tag-quality-evolution';

interface Props {
  result: EvolutionResult;
  contractKeyNames: string[];
  hasContract: boolean;
  defaultExplorerKey: string | null;
  subFilterIgnored?: boolean;
}

const GRANULARITIES: Array<{ value: 'day' | 'week' | 'month'; label: string }> = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
];

const RANGES: Array<{ value: '1m' | '3m' | '6m' | '12m' | 'all'; label: string }> = [
  { value: '1m', label: '1m' },
  { value: '3m', label: '3m' },
  { value: '6m', label: '6m' },
  { value: '12m', label: '12m' },
  { value: 'all', label: 'Todo' },
];

const LINE_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

function fmtPct(n: number | null): string {
  if (n === null) return '—';
  return `${Math.round(n * 100)}%`;
}

function fmtPp(n: number | null): string {
  if (n === null) return '—';
  const v = Math.round(n * 100);
  const sign = v > 0 ? '+' : '';
  return `${sign}${v} pp`;
}

export function EvolutionView({
  result,
  contractKeyNames,
  hasContract,
  defaultExplorerKey,
  subFilterIgnored = false,
}: Props) {
  const [params, setParams] = useQueryStates(
    {
      gran: parseAsString.withDefault('month'),
      range: parseAsString.withDefault('6m'),
      mode: parseAsString.withDefault('agg'),
      key: parseAsString.withDefault(''),
    },
    { shallow: false },
  );

  // Sprint 3.3: hidden state para ToggleableLegend (click oculta/muestra serie).
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // Sprint 6 (M29): useTransition para que los toggles granularidad/rango/modo
  // mantengan el render anterior visible y deshabiliten interacciones mientras
  // el RSC roundtrip resuelve la nueva data.
  const [isPending, startTransition] = useTransition();
  const updateParams = (patch: Partial<typeof params>) => {
    startTransition(() => {
      void setParams(patch);
    });
  };

  const isPerSub = params.mode === 'per-sub';

  // Filtra el sentinel `__empty__` que devuelve el service cuando el contrato
  // no tiene etiquetas requeridas con valores usables. No tiene representación útil
  // en el gráfico.
  const visibleSeries = result.series.filter((s) => s.subId !== '__empty__');

  const chartRows = (() => {
    if (visibleSeries.length === 0) return [];
    const first = visibleSeries[0];
    if (!first) return [];
    const allPeriods = first.points.map((p) => p.periodStart);
    return allPeriods.map((periodStart, idx) => {
      const row: Record<string, number | string | null> = {
        periodStart,
        label: first.points[idx]?.periodLabel ?? '',
      };
      visibleSeries.forEach((s) => {
        const key = s.subId ?? 'agg';
        const point = s.points[idx];
        row[key] =
          point?.cobertura !== null && point?.cobertura !== undefined ? point.cobertura * 100 : null;
      });
      return row;
    });
  })();

  const fmtTooltip = (v: number) =>
    Number.isFinite(v) ? `${Math.round(v)}%` : '—';

  return (
    <div className="space-y-6">
      <Card
        className={`px-4 ${isPending ? 'pointer-events-none opacity-60' : ''}`}
        aria-busy={isPending}
      >
       <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-muted-foreground text-xs font-medium">Granularidad</label>
          <div
            role="tablist"
            aria-label="Granularidad de la evolución"
            className="inline-flex gap-1 rounded-md border p-1"
          >
            {GRANULARITIES.map((g) => {
              const isActive = params.gran === g.value;
              return (
                <button
                  key={g.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => updateParams({ gran: g.value })}
                  className={`rounded px-2 py-1 text-xs ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-muted-foreground text-xs font-medium">Rango</label>
          <div
            role="tablist"
            aria-label="Rango temporal de la evolución"
            className="inline-flex gap-1 rounded-md border p-1"
          >
            {RANGES.map((r) => {
              const isActive = params.range === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => updateParams({ range: r.value })}
                  className={`rounded px-2 py-1 text-xs ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="coverage-key" className="text-muted-foreground text-xs font-medium">
            Etiqueta
          </label>
          <CoverageKeyDropdown
            contractKeys={contractKeyNames}
            defaultSelected={defaultExplorerKey ?? undefined}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-muted-foreground text-xs font-medium">Vista</label>
          <div
            role="tablist"
            aria-label="Modo de la vista de evolución"
            className="inline-flex gap-1 rounded-md border p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isPerSub}
              onClick={() => updateParams({ mode: 'agg' })}
              className={`rounded px-2 py-1 text-xs ${!isPerSub ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            >
              Agregado
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isPerSub}
              onClick={() => updateParams({ mode: 'per-sub' })}
              className={`rounded px-2 py-1 text-xs ${isPerSub ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            >
              Por sub
            </button>
          </div>
        </div>
       </div>
      </Card>

      {subFilterIgnored && (
        <p className="text-muted-foreground text-xs italic">
          Filtro de sub no aplica en vista Por sub.
        </p>
      )}

      {result.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900/40 dark:bg-amber-950/30">
          {result.warnings.map((w) => (
            <p key={w} className="text-amber-900 dark:text-amber-100">
              {w}
            </p>
          ))}
        </div>
      )}

      {chartRows.length === 0 ? (
        <Card className="px-4 py-8">
          <div className="text-muted-foreground space-y-1 text-center text-sm">
            <p className="font-medium">No hay datos para graficar</p>
            <p className="text-xs">
              {hasContract
                ? 'El contrato vigente no tiene etiquetas requeridas con valores usables, o el rango seleccionado no tiene actividad. Ajuste granularidad o rango.'
                : 'No hay actividad en el rango seleccionado para esta etiqueta. Ajuste granularidad o rango.'}
            </p>
          </div>
        </Card>
      ) : (
        <Card className="px-4">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  content={(props) => (
                    <ChartTooltip
                      active={props.active}
                      payload={props.payload}
                      label={props.label}
                      formatter={fmtTooltip}
                    />
                  )}
                />
                {isPerSub && (
                  <Legend
                    content={(props) => (
                      <ToggleableLegend
                        payload={props.payload}
                        hidden={hidden}
                        onToggle={toggle}
                      />
                    )}
                  />
                )}
                {visibleSeries.map((s, idx) => {
                  const key = s.subId ?? 'agg';
                  return (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      name={s.subName ?? 'Cobertura'}
                      hide={hidden.has(key)}
                      stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                      connectNulls={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {!isPerSub && result.kpisAgg && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="px-4">
            <div>
              <p className="text-muted-foreground text-xs">Cobertura actual</p>
              <p className="mt-1 text-2xl font-semibold">{fmtPct(result.kpisAgg.current)}</p>
            </div>
          </Card>
          <Card className="px-4">
            <div>
              <p className="text-muted-foreground text-xs">vs período anterior</p>
              <p className="mt-1 text-2xl font-semibold">{fmtPp(result.kpisAgg.vsPrevious)}</p>
            </div>
          </Card>
          <Card className="px-4">
            <div>
              <p className="text-muted-foreground text-xs">vs inicio del rango</p>
              <p className="mt-1 text-2xl font-semibold">{fmtPp(result.kpisAgg.vsRangeStart)}</p>
            </div>
          </Card>
        </div>
      )}

      {isPerSub && result.kpisPerSub && (
        <Card className="p-0">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground border-b text-xs">
              <tr>
                <th className="px-4 py-2 text-left">Sub</th>
                <th className="px-4 py-2 text-right">Actual</th>
                <th className="px-4 py-2 text-right">vs anterior</th>
                <th className="px-4 py-2 text-right">vs inicio rango</th>
              </tr>
            </thead>
            <tbody>
              {result.kpisPerSub.map((k) => (
                <tr key={k.subId} className="border-b last:border-0">
                  <td className="px-4 py-2 text-xs">{k.subName}</td>
                  <td className="px-4 py-2 text-right">{fmtPct(k.current)}</td>
                  <td className="px-4 py-2 text-right">{fmtPp(k.vsPrevious)}</td>
                  <td className="px-4 py-2 text-right">{fmtPp(k.vsRangeStart)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
