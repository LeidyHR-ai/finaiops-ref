---
sprint_id: '3.3'
title: 'Tag Analytics — Sprint 3.3 (Evolution chart: migración a primitivas del sistema)'
date: 2026-06-06
scope: M38 + B4 (duplicado)
ready_for_impl: true
---

# Sprint 3.3 — Evolution view: ChartTooltip + ToggleableLegend + grid tokenizado

## Contexto

`apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx` renderiza un `LineChart` (Recharts) con `Tooltip`, `Legend` y `CartesianGrid` por defecto, sin tokens del sistema. M38 + B4 (duplicado) piden alinear el chart al patrón canónico de `apps/web/src/components/charts/line-chart.tsx`.

Anti-Goal: NO migrar `evolution-view.tsx` a usar `LineChartCard` completo. La vista tiene controles propios (gran/range/key/mode), warnings, KPIs agregados y tabla per-sub que `LineChartCard` no soporta. SOLO migrar los 4 sub-componentes Recharts del bloque chart (líneas ~214-245).

## Verificación del patrón (line-chart.tsx)

`ToggleableLegend` NO tiene state interno. El parent maneja `useState<Set<string>>(new Set())` y le pasa `hidden` + `onToggle`. Las `<Line>` se ocultan con `hide={hidden.has(key)}`. Patrón confirmado en `line-chart.tsx` líneas 50-57, 76-80, 86-89.

→ Nota correctiva al shape prompt: el useState SÍ es necesario en `EvolutionView`. El "state propio" mencionado en el shape no existe en el primitive — la verificación cambia la suposición pero no el scope.

## Cambios exactos

### 1. Imports — bloque actual (líneas 4-15)

Mantener Recharts (`LineChart`, `Line`, `XAxis`, `YAxis`, `CartesianGrid`, `Tooltip`, `Legend`, `ResponsiveContainer`). Agregar:

```ts
import { useState } from 'react';
// ...
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { ToggleableLegend } from '@/components/charts/toggleable-legend';
```

### 2. State para legend toggleable

Dentro del componente `EvolutionView`, después del `useQueryStates` (línea ~77) y antes de `const isPerSub = ...`:

```ts
const [hidden, setHidden] = useState<Set<string>>(new Set());
const toggle = (key: string) =>
  setHidden((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });
```

### 3. Formatter del tooltip

Justo antes del `return`, declarar el formatter (porcentaje entero — alineado al `tickFormatter` del YAxis):

```ts
const fmtTooltip = (v: number) => (Number.isFinite(v) ? `${Math.round(v)}%` : '—');
```

### 4. Bloque `<LineChart>` — reemplazo exacto (líneas 217-242)

ANTES:

```tsx
<LineChart data={chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
  <XAxis dataKey="label" className="text-xs" />
  <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} className="text-xs" />
  <Tooltip
    formatter={(value: unknown) =>
      value === null || value === undefined ? '—' : `${Math.round(Number(value))}%`
    }
  />
  {isPerSub && <Legend />}
  {visibleSeries.map((s, idx) => {
    const key = s.subId ?? 'agg';
    return (
      <Line
        key={key}
        type="monotone"
        dataKey={key}
        name={s.subName ?? 'Cobertura'}
        stroke={LINE_COLORS[idx % LINE_COLORS.length]}
        dot={{ r: 3 }}
        activeDot={{ r: 5 }}
        connectNulls={false}
      />
    );
  })}
</LineChart>
```

DESPUÉS:

```tsx
<LineChart data={chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
  <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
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
        <ToggleableLegend payload={props.payload} hidden={hidden} onToggle={toggle} />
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
```

Diferencias clave:

- `CartesianGrid` ahora usa `stroke="var(--border)"` (token), no `className="stroke-muted"`.
- `XAxis` recibe `tick={{ fontSize: 11 }}` y `interval="preserveStartEnd"`.
- `YAxis` recibe `tick={{ fontSize: 11 }}` (consistente con XAxis).
- `Tooltip` ahora usa `content={<ChartTooltip … />}`, no `formatter` prop default.
- `Legend` (sólo en `isPerSub`) ahora usa `content={<ToggleableLegend … />}`. En modo agregado no hay legend (una sola serie, no aporta).
- `<Line>` recibe `hide={hidden.has(key)}` para honrar el toggle.

## Anti-Goals (re-confirmar)

- NO usar `LineChartCard`. Se pierde el control de margins, legend condicional (`isPerSub`), domain `[0,100]`, y `dot/activeDot` custom.
- NO tocar imports de Recharts fuera de la sección del chart.
- NO tocar la Card contenedora ni el wrapper `h-72`.
- NO tocar las filas KPIs ni la tabla per-sub.
- NO modificar `useQueryStates`, `chartRows` builder, `visibleSeries`, ni la lógica de warnings.
- NO renombrar `LINE_COLORS` (vive en el archivo y ya usa `var(--chart-*)`).

## Copy

Sin copy nuevo. El tooltip muestra `name` (que ya viene en español: `subName` desde el server, o `'Cobertura'` como fallback). Confirmar que tests `copy-no-voseo` y `copy-no-anglicismos` no fallan (no se introduce texto nuevo).

## Validation gate

1. `pnpm --filter web typecheck`
2. `pnpm --filter web lint`
3. `pnpm --filter web test` (incluye `copy-no-voseo.test.ts`, `copy-no-anglicismos.test.ts`)
4. `pnpm --filter web build` (Next 16 build, timeout 600s)
5. Smoke local: `/coverage?view=evolution` con `gran=month, mode=agg` y luego `mode=per-sub` con 3+ subs. Verificar:
   - Tooltip se ve con estilo `bg-popover ring-foreground/10` y filas tabulares.
   - En `per-sub`, hacer click en un legend item oculta la línea y la tachadura visual (`line-through`).
   - Grid lines visibles pero discretas (no muted).
   - Ticks de XAxis preservan inicio y fin (no aparece ningún "..." raro con muchos puntos).

## Commit

Branch: `feat/tag-quality-sprint-3-3-design` (renombrar desde el branch que asigne `EnterWorktree`).

Mensaje:

```
feat(tag-quality): Sprint 3.3 — Evolution chart con ChartTooltip + ToggleableLegend

Migra apps/web/src/app/(dashboard)/tag-quality/coverage/_components/
evolution-view.tsx al patrón canónico de charts del sistema:

- CartesianGrid stroke="var(--border)" (token)
- XAxis interval="preserveStartEnd" + tick fontSize 11
- Tooltip con <ChartTooltip> (bg-popover, ring tokenizado, filas tabulares)
- Legend con <ToggleableLegend> en modo per-sub (click → hide serie)
- <Line hide={hidden.has(key)}> para honrar toggle

Cierra M38 + B4 (duplicado) del audit Tag Analytics.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
```
