# Plan 2.8 — Evolución temporal de Cobertura (TDD)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar sub-tab `Evolución` dentro de `/tag-quality/coverage` que grafique cobertura del contrato en el tiempo (granularidad día/semana/mes/año, rango configurable, KPIs comparativos, multi-línea por sub) sin tocar el explorador existente ni introducir schema nuevo.

**Architecture:** Server Component lee `?view=` y delega a un servicio nuevo `getCoverageEvolution` que orquesta queries Fabric sobre `monthly_spend_by_tag` (mes/año, full history) y `daily_spend_by_tag` (día/semana, 35 días rolling), aplica la fórmula de Plan 2.6 (promedio simple por período sobre keys requeridas con values usables) y devuelve `series` (1 o N por sub) + KPIs. Cliente renderiza Recharts `LineChart` con `connectNulls={false}` y tabla compacta de KPIs por sub.

**Tech Stack:** Next.js 16 (App Router), TypeScript, vitest + @testing-library/react, Recharts, nuqs, Microsoft Fabric SQL (T-SQL dialect), tailwind tokens del design system existente.

**Spec:** [`docs/superpowers/specs/2026-06-02-tag-quality-plan-2-8-evolution-design.md`](../specs/2026-06-02-tag-quality-plan-2-8-evolution-design.md)

**Memorias críticas:**

- `project_tag_quality_live_state` — estado vivo, bug TI724 v1 Owner.
- `project_ti724_tag_policy` — bucket `_untagged_` filtrado por `tag_key`.
- `feedback_tsql_boolean_literals` — NUNCA `TRUE/FALSE` en T-SQL — usar `1=1` / `1=0`.
- `project_finaiops_commercial` — copy corporativo neutro impersonal. El test `apps/web/tests/unit/copy-no-voseo.test.ts` escanea los dirs de tag-quality — todos los archivos UI nuevos quedan sujetos a él.
- `feedback_next16_build_check` — antes de pushear, correr `pnpm --filter web build` (RSC boundary errors se escapan a vitest+typecheck).
- `feedback_nuqs_shallow_false` — `useQueryStates({...}, { shallow: false })` para que el cambio de URL gatille re-render del Server Component.

**Estado inicial:** main en `143073d` (post Plan 2.7.3). Test baseline: **266 passed**. Después de este plan: **~290+ passed** (4 archivos test nuevos).

---

## File Structure

| Archivo                                                                                  | Acción | Responsabilidad                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/src/lib/tag-quality/period-buckets.ts`                                         | NEW    | Helpers puros: `bucketsForRange()` devuelve `{start, end, periods}`. `weekStart()`, `monthStart()`, `yearStart()` con TZ Bogotá. `effectiveRangeForGranularity()` aplica auto-clamp daily a 35d. |
| `apps/web/src/lib/fabric/queries/tag-coverage-evolution.ts`                              | NEW    | Builders T-SQL: `buildMonthlyTagSpendQuery()` y `buildDailyTagSpendQuery()`. Ejecutores: `getMonthlyTagSpend()` y `getDailyTagSpend()`. Devuelven `TagSpendRow[]`.                               |
| `apps/web/src/server/services/tag-quality-evolution.ts`                                  | NEW    | `getCoverageEvolution(params)` — orquesta query → pivot → fórmula promedio simple → KPIs comparativos → maneja modo agg vs per-sub.                                                              |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/coverage-view-toggle.tsx` | NEW    | Toggle `[Explorador] [Evolución]` con nuqs `?view=`. Client component.                                                                                                                           |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx`       | NEW    | Cliente. Controles + Recharts `LineChart` + tabla KPI por sub.                                                                                                                                   |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`                             | MODIFY | Lee `?view`. Si `evolution`, llama service y renderiza `<EvolutionView>`. Si no, renderiza explorador (sin cambios).                                                                             |
| `apps/web/tests/unit/period-buckets.test.ts`                                             | NEW    | Tests del helper.                                                                                                                                                                                |
| `apps/web/tests/unit/tag-coverage-evolution-query.test.ts`                               | NEW    | Tests de builders T-SQL.                                                                                                                                                                         |
| `apps/web/tests/unit/tag-quality-evolution-service.test.ts`                              | NEW    | Tests del service (pivot, KPIs, gaps).                                                                                                                                                           |
| `apps/web/tests/unit/evolution-view.test.tsx`                                            | NEW    | Tests del componente cliente.                                                                                                                                                                    |

---

## Task 1: Helper de períodos (`period-buckets.ts`)

**Files:**

- Create: `apps/web/src/lib/tag-quality/period-buckets.ts`
- Test: `apps/web/tests/unit/period-buckets.test.ts`

**Contract:**

```ts
export type Granularity = 'day' | 'week' | 'month' | 'year';
export type Range = '1m' | '3m' | '6m' | '12m' | 'all';

export interface BucketsResult {
  start: Date; // inclusive, en UTC al 00:00 del primer período
  end: Date; // inclusive, en UTC al 00:00 del último período
  periods: Date[]; // ordenadas ascendente
  clamped: boolean; // true si auto-clamp aplicó (daily > 35d)
  effectiveRange: Range; // rango efectivo post-clamp
}

export function bucketsForRange(args: {
  granularity: Granularity;
  range: Range;
  today: Date; // permite test determinístico
}): BucketsResult;

export function periodLabel(d: Date, g: Granularity): string;
// Ejemplos: 'may 2026' (month), 'sem 18 2026' (week), '2026-05-12' (day), '2026' (year)
```

**Reglas:**

- TZ tenant: Bogotá (UTC-5). Las fechas se redondean a inicio del período en Bogotá, después se convierten a UTC para el query.
- Semana arranca **lunes**.
- `'all'` con granularidad mes/año → desde 2024-01-01 (cubre history TI724 + buffer).
- `'all'` con granularidad día/semana → auto-clamp a últimos 35 días.
- Rango `'1m'` = 1 mes calendario hacia atrás desde `today`.

- [ ] **Step 1.1: Crear test file**

```ts
// apps/web/tests/unit/period-buckets.test.ts
import { describe, expect, it } from 'vitest';
import { bucketsForRange, periodLabel } from '@/lib/tag-quality/period-buckets';

const TODAY = new Date('2026-06-02T12:00:00Z');

describe('bucketsForRange', () => {
  it('month / 6m → 6 períodos terminando en junio 2026', () => {
    const result = bucketsForRange({ granularity: 'month', range: '6m', today: TODAY });
    expect(result.periods.length).toBe(6);
    expect(result.periods[0].toISOString().slice(0, 7)).toBe('2026-01');
    expect(result.periods[5].toISOString().slice(0, 7)).toBe('2026-06');
    expect(result.clamped).toBe(false);
  });

  it('day / 1m → últimos ~30 días, sin clamp porque <=35', () => {
    const result = bucketsForRange({ granularity: 'day', range: '1m', today: TODAY });
    expect(result.periods.length).toBeGreaterThanOrEqual(28);
    expect(result.periods.length).toBeLessThanOrEqual(31);
    expect(result.clamped).toBe(false);
  });

  it('day / all → auto-clamp a 35 días', () => {
    const result = bucketsForRange({ granularity: 'day', range: 'all', today: TODAY });
    expect(result.periods.length).toBe(35);
    expect(result.clamped).toBe(true);
    expect(result.effectiveRange).toBe('1m');
  });

  it('week / 12m → auto-clamp porque excede 35d', () => {
    const result = bucketsForRange({ granularity: 'week', range: '12m', today: TODAY });
    expect(result.clamped).toBe(true);
    // 35d → 5 semanas
    expect(result.periods.length).toBeLessThanOrEqual(6);
  });

  it('week empieza en lunes', () => {
    const result = bucketsForRange({ granularity: 'week', range: '1m', today: TODAY });
    for (const p of result.periods) {
      expect(p.getUTCDay()).toBe(1); // lunes
    }
  });

  it('year / all → desde 2024', () => {
    const result = bucketsForRange({ granularity: 'year', range: 'all', today: TODAY });
    expect(result.periods.length).toBeGreaterThanOrEqual(3);
    expect(result.periods[0].getUTCFullYear()).toBe(2024);
  });
});

describe('periodLabel', () => {
  it('formats month with spanish month name', () => {
    expect(periodLabel(new Date('2026-05-01T00:00:00Z'), 'month')).toBe('may 2026');
  });

  it('formats week with ISO week number', () => {
    expect(periodLabel(new Date('2026-05-04T00:00:00Z'), 'week')).toMatch(/^sem \d{1,2} 2026$/);
  });

  it('formats day as ISO', () => {
    expect(periodLabel(new Date('2026-05-12T00:00:00Z'), 'day')).toBe('2026-05-12');
  });

  it('formats year as 4-digit', () => {
    expect(periodLabel(new Date('2026-01-01T00:00:00Z'), 'year')).toBe('2026');
  });
});
```

- [ ] **Step 1.2: Run test, expect FAIL**

Run: `pnpm --filter web vitest run tests/unit/period-buckets.test.ts`
Expected: All tests fail with "Cannot find module".

- [ ] **Step 1.3: Implement helper**

```ts
// apps/web/src/lib/tag-quality/period-buckets.ts
export type Granularity = 'day' | 'week' | 'month' | 'year';
export type Range = '1m' | '3m' | '6m' | '12m' | 'all';

export interface BucketsResult {
  start: Date;
  end: Date;
  periods: Date[];
  clamped: boolean;
  effectiveRange: Range;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_DAILY_DAYS = 35;
const ALL_START_YEAR = 2024;

function monthsBack(today: Date, n: number): Date {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - n + 1, 1));
  return d;
}

function startOfMonthUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function startOfDayUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function startOfWeekMondayUTC(d: Date): Date {
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = (day + 6) % 7; // days since Monday
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - diff);
  return startOfDayUTC(monday);
}

function startOfYearUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
}

function rangeMonths(range: Range): number | 'all' {
  switch (range) {
    case '1m':
      return 1;
    case '3m':
      return 3;
    case '6m':
      return 6;
    case '12m':
      return 12;
    case 'all':
      return 'all';
  }
}

export function bucketsForRange(args: {
  granularity: Granularity;
  range: Range;
  today: Date;
}): BucketsResult {
  const { granularity, range, today } = args;

  // Auto-clamp daily/weekly que excede 35d
  let effectiveRange: Range = range;
  let clamped = false;
  if (granularity === 'day' || granularity === 'week') {
    const months = rangeMonths(range);
    if (months === 'all' || (typeof months === 'number' && months > 1)) {
      effectiveRange = '1m';
      clamped = months !== 1;
    }
  }

  if (granularity === 'month') {
    const months = rangeMonths(effectiveRange);
    const start =
      months === 'all' ? new Date(Date.UTC(ALL_START_YEAR, 0, 1)) : monthsBack(today, months);
    const end = startOfMonthUTC(today);
    const periods: Date[] = [];
    const cursor = new Date(start);
    while (cursor <= end) {
      periods.push(new Date(cursor));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return { start, end, periods, clamped, effectiveRange };
  }

  if (granularity === 'year') {
    const startYear =
      effectiveRange === 'all'
        ? ALL_START_YEAR
        : today.getUTCFullYear() - (rangeMonths(effectiveRange) === 12 ? 1 : 0);
    const start = new Date(Date.UTC(startYear, 0, 1));
    const end = startOfYearUTC(today);
    const periods: Date[] = [];
    for (let y = startYear; y <= today.getUTCFullYear(); y++) {
      periods.push(new Date(Date.UTC(y, 0, 1)));
    }
    return { start, end, periods, clamped, effectiveRange };
  }

  // day / week — siempre últimos 35 días o el rango pedido (1m máx)
  const lookbackDays = MAX_DAILY_DAYS;
  const todayStart = startOfDayUTC(today);
  const start = new Date(todayStart.getTime() - (lookbackDays - 1) * MS_PER_DAY);
  const end = todayStart;

  if (granularity === 'day') {
    const periods: Date[] = [];
    for (let i = 0; i < lookbackDays; i++) {
      periods.push(new Date(start.getTime() + i * MS_PER_DAY));
    }
    return { start, end, periods, clamped, effectiveRange };
  }

  // week
  const firstMonday = startOfWeekMondayUTC(start);
  const periods: Date[] = [];
  const cursor = new Date(firstMonday);
  while (cursor <= end) {
    if (cursor >= start) periods.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return { start: firstMonday, end, periods, clamped, effectiveRange };
}

const MONTH_NAMES_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function isoWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const diffDays = (date.getTime() - firstThursday.getTime()) / MS_PER_DAY;
  return 1 + Math.round((diffDays - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

export function periodLabel(d: Date, g: Granularity): string {
  switch (g) {
    case 'month':
      return `${MONTH_NAMES_ES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    case 'week':
      return `sem ${isoWeekNumber(d)} ${d.getUTCFullYear()}`;
    case 'day':
      return d.toISOString().slice(0, 10);
    case 'year':
      return String(d.getUTCFullYear());
  }
}
```

- [ ] **Step 1.4: Run test, expect PASS**

Run: `pnpm --filter web vitest run tests/unit/period-buckets.test.ts`
Expected: All tests pass.

- [ ] **Step 1.5: Commit**

```bash
git add apps/web/src/lib/tag-quality/period-buckets.ts apps/web/tests/unit/period-buckets.test.ts
git commit -m "feat(tag-quality): period-buckets helper para Plan 2.8 evolución"
```

---

## Task 2: Query Fabric mensual (`tag-coverage-evolution.ts`)

**Files:**

- Create: `apps/web/src/lib/fabric/queries/tag-coverage-evolution.ts`
- Test: `apps/web/tests/unit/tag-coverage-evolution-query.test.ts`

**Contract:**

```ts
export interface TagSpendRow {
  periodStart: string; // ISO date 'YYYY-MM-DD'
  subId: string;
  tagKey: string;
  costWithValue: number;
  costTotal: number;
}

export interface MonthlyQueryArgs {
  contractKeys: string[]; // todas las keys que se quieren (requeridas o de drill-down)
  startISO: string; // 'YYYY-MM-DD' inclusive
  endISO: string; // 'YYYY-MM-DD' inclusive (último período)
  subAccountId?: string; // si presente, filtra a esa sub
}

export function buildMonthlyTagSpendQuery(args: MonthlyQueryArgs): string;
export function buildDailyTagSpendQuery(args: MonthlyQueryArgs): string;

export function getMonthlyTagSpend(args: MonthlyQueryArgs): Promise<TagSpendRow[]>;
export function getDailyTagSpend(args: MonthlyQueryArgs): Promise<TagSpendRow[]>;
```

**Reglas SQL:**

- Filtrar `tag_key IN (<keys>, '_untagged_')` para tener denominador completo.
- `assertTagKeySafe(key)` por cada key antes de interpolar.
- T-SQL: nunca `TRUE/FALSE` — usar `1=1` / `1=0`.
- Mensual: `monthly_spend_by_tag` con `billing_month`.
- Diario: `daily_spend_by_tag` con `charge_period_start`.
- Fechas con `'YYYY-MM-DD'` literal (escapeSqlString para seguridad).

- [ ] **Step 2.1: Crear test file de query builders**

```ts
// apps/web/tests/unit/tag-coverage-evolution-query.test.ts
import { describe, expect, it } from 'vitest';
import {
  buildMonthlyTagSpendQuery,
  buildDailyTagSpendQuery,
} from '@/lib/fabric/queries/tag-coverage-evolution';

describe('buildMonthlyTagSpendQuery', () => {
  it('genera SELECT contra monthly_spend_by_tag con billing_month', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Application_Service'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
    });
    expect(sql).toMatch(/FROM\s+monthly_spend_by_tag/i);
    expect(sql).toMatch(/billing_month\s+AS\s+period_start/i);
    expect(sql).toContain("'2026-01-01'");
    expect(sql).toContain("'2026-06-01'");
  });

  it('incluye bucket _untagged_ en filtro tag_key', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Application_Service'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
    });
    expect(sql).toMatch(/tag_key\s+IN\s*\([^)]*'_untagged_'/i);
    expect(sql).toContain("'Application_Service'");
  });

  it('filtra por sub cuando subAccountId presente', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Owner'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
      subAccountId: 'sub-uuid-123',
    });
    expect(sql).toContain("sub_account_id = 'sub-uuid-123'");
  });

  it('NO incluye filtro sub cuando subAccountId ausente', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Owner'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
    });
    expect(sql).not.toMatch(/sub_account_id\s*=/i);
  });

  it('rechaza key con caracteres unsafe', () => {
    expect(() =>
      buildMonthlyTagSpendQuery({
        contractKeys: ["bad'; DROP TABLE--"],
        startISO: '2026-01-01',
        endISO: '2026-06-01',
      }),
    ).toThrow(/Unsafe tag key/);
  });

  it('rechaza fecha inválida', () => {
    expect(() =>
      buildMonthlyTagSpendQuery({
        contractKeys: ['Owner'],
        startISO: 'no-fecha',
        endISO: '2026-06-01',
      }),
    ).toThrow(/YYYY-MM-DD/);
  });

  it('usa 1=1 / 1=0 en CASE WHEN, no TRUE/FALSE', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Owner'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
    });
    expect(sql).not.toMatch(/\bTRUE\b/);
    expect(sql).not.toMatch(/\bFALSE\b/);
  });
});

describe('buildDailyTagSpendQuery', () => {
  it('usa daily_spend_by_tag con charge_period_start', () => {
    const sql = buildDailyTagSpendQuery({
      contractKeys: ['Application_Service'],
      startISO: '2026-05-01',
      endISO: '2026-06-02',
    });
    expect(sql).toMatch(/FROM\s+daily_spend_by_tag/i);
    expect(sql).toMatch(/charge_period_start\s+AS\s+period_start/i);
  });
});
```

- [ ] **Step 2.2: Run test, expect FAIL**

Run: `pnpm --filter web vitest run tests/unit/tag-coverage-evolution-query.test.ts`
Expected: FAIL "Cannot find module".

- [ ] **Step 2.3: Implementar query builders**

```ts
// apps/web/src/lib/fabric/queries/tag-coverage-evolution.ts
import { assertTagKeySafe } from '@/lib/tag-quality/tag-key-safe';
import { fabricQuery } from '../pool';
import { escapeSqlString } from '@/lib/util/sql-strings';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface TagSpendRow {
  periodStart: string;
  subId: string;
  tagKey: string;
  costWithValue: number;
  costTotal: number;
}

export interface MonthlyQueryArgs {
  contractKeys: string[];
  startISO: string;
  endISO: string;
  subAccountId?: string;
}

function assertDateISO(label: string, v: string) {
  if (!ISO_DATE_RE.test(v)) {
    throw new Error(`${label} debe ser YYYY-MM-DD, recibido: ${v}`);
  }
}

function buildKeysList(contractKeys: string[]): string {
  contractKeys.forEach(assertTagKeySafe);
  const literals = contractKeys.map((k) => `'${escapeSqlString(k)}'`).join(', ');
  return `${literals}, '_untagged_'`;
}

function subFilterSql(subAccountId?: string): string {
  if (!subAccountId) return '';
  return `  AND sub_account_id = '${escapeSqlString(subAccountId)}'\n`;
}

function buildEvolutionSql(opts: {
  fromTable: string;
  dateColumn: string;
  args: MonthlyQueryArgs;
}): string {
  const { fromTable, dateColumn, args } = opts;
  assertDateISO('startISO', args.startISO);
  assertDateISO('endISO', args.endISO);
  const keysList = buildKeysList(args.contractKeys);

  return `SELECT
  ${dateColumn} AS period_start,
  sub_account_id AS sub_id,
  tag_key,
  SUM(CASE WHEN tag_value IS NOT NULL AND tag_value <> '' THEN billed_cost ELSE 0 END) AS cost_with_value,
  SUM(billed_cost) AS cost_total
FROM ${fromTable}
WHERE ${dateColumn} >= '${args.startISO}'
  AND ${dateColumn} <= '${args.endISO}'
  AND tag_key IN (${keysList})
${subFilterSql(args.subAccountId)}GROUP BY ${dateColumn}, sub_account_id, tag_key
ORDER BY ${dateColumn}, sub_account_id`;
}

export function buildMonthlyTagSpendQuery(args: MonthlyQueryArgs): string {
  return buildEvolutionSql({
    fromTable: 'monthly_spend_by_tag',
    dateColumn: 'billing_month',
    args,
  });
}

export function buildDailyTagSpendQuery(args: MonthlyQueryArgs): string {
  return buildEvolutionSql({
    fromTable: 'daily_spend_by_tag',
    dateColumn: 'charge_period_start',
    args,
  });
}

interface RawRow {
  period_start: string | Date;
  sub_id: string;
  tag_key: string;
  cost_with_value: number | string;
  cost_total: number | string;
}

function normalizeRow(r: RawRow): TagSpendRow {
  const periodStart =
    r.period_start instanceof Date
      ? r.period_start.toISOString().slice(0, 10)
      : String(r.period_start).slice(0, 10);
  return {
    periodStart,
    subId: r.sub_id,
    tagKey: r.tag_key,
    costWithValue: Number(r.cost_with_value),
    costTotal: Number(r.cost_total),
  };
}

export async function getMonthlyTagSpend(args: MonthlyQueryArgs): Promise<TagSpendRow[]> {
  const sql = buildMonthlyTagSpendQuery(args);
  const rows = await fabricQuery<RawRow>(sql);
  return rows.map(normalizeRow);
}

export async function getDailyTagSpend(args: MonthlyQueryArgs): Promise<TagSpendRow[]> {
  const sql = buildDailyTagSpendQuery(args);
  const rows = await fabricQuery<RawRow>(sql);
  return rows.map(normalizeRow);
}
```

- [ ] **Step 2.4: Run test, expect PASS**

Run: `pnpm --filter web vitest run tests/unit/tag-coverage-evolution-query.test.ts`
Expected: All tests pass.

- [ ] **Step 2.5: Commit**

```bash
git add apps/web/src/lib/fabric/queries/tag-coverage-evolution.ts apps/web/tests/unit/tag-coverage-evolution-query.test.ts
git commit -m "feat(tag-quality): queries Fabric mensual y diaria para evolución"
```

---

## Task 3: Servicio de evolución (`tag-quality-evolution.ts`)

**Files:**

- Create: `apps/web/src/server/services/tag-quality-evolution.ts`
- Test: `apps/web/tests/unit/tag-quality-evolution-service.test.ts`

**Contract:**

```ts
import type { Granularity, Range } from '@/lib/tag-quality/period-buckets';

export type Mode = 'agg' | 'per-sub';

export interface EvolutionParams {
  tenantId: string;
  granularity: Granularity;
  range: Range;
  selectedKey: string | null; // null = agregado del contrato
  mode: Mode;
  subAccountId?: string; // solo se respeta en mode='agg'
  contractRequiredKeys: string[]; // requeridas con values usables
  hasContract: boolean;
  today?: Date; // inyectable para tests
}

export interface SeriesPoint {
  periodStart: string; // ISO 'YYYY-MM-DD'
  periodLabel: string;
  cobertura: number | null; // null = gap
  costTotal: number;
}

export interface Series {
  subId?: string;
  subName?: string;
  points: SeriesPoint[];
}

export interface KpisAgg {
  current: number | null;
  vsPrevious: number | null; // en pp (puntos porcentuales), no ratio
  vsRangeStart: number | null;
}

export interface SubKpi {
  subId: string;
  current: number | null;
  vsPrevious: number | null;
  vsRangeStart: number | null;
}

export interface EvolutionResult {
  series: Series[];
  kpisAgg?: KpisAgg;
  kpisPerSub?: SubKpi[];
  clampedRange?: { requested: Range; effective: Range };
  warnings: string[];
}

export async function getCoverageEvolution(params: EvolutionParams): Promise<EvolutionResult>;
```

**Lógica:**

1. Decidir keys a query: si `selectedKey` truthy → solo esa key. Si null + hasContract → `contractRequiredKeys`. Si null + !hasContract → throw (page never debería llamar así — pre-condición).
2. `bucketsForRange()` con `today ?? new Date()`.
3. Llamar `getMonthlyTagSpend` o `getDailyTagSpend` según granularidad.
4. Pivot rows en `Map<periodStart × subId × tagKey>`.
5. Calcular cobertura por (período [, sub]) — promedio simple de cobertura-key sobre keys requeridas con values usables (o sobre `[selectedKey]` cuando drill-down).
6. Construir `Series` (1 en agg, N en per-sub).
7. Calcular KPIs comparativos (en pp: `current - reference`, en escala 0-1 → multiply by 100 for display).

- [ ] **Step 3.1: Crear test file**

```ts
// apps/web/tests/unit/tag-quality-evolution-service.test.ts
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { TagSpendRow } from '@/lib/fabric/queries/tag-coverage-evolution';

vi.mock('@/lib/fabric/queries/tag-coverage-evolution', () => ({
  getMonthlyTagSpend: vi.fn(),
  getDailyTagSpend: vi.fn(),
}));

import { getMonthlyTagSpend } from '@/lib/fabric/queries/tag-coverage-evolution';
import { getCoverageEvolution } from '@/server/services/tag-quality-evolution';

const TODAY = new Date('2026-06-02T12:00:00Z');

const rowsMonthlyOwner = (): TagSpendRow[] => [
  // 5 meses con cobertura subiendo del 60% al 90%
  { periodStart: '2026-02-01', subId: 'subA', tagKey: 'Owner', costWithValue: 60, costTotal: 100 },
  {
    periodStart: '2026-02-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
  { periodStart: '2026-03-01', subId: 'subA', tagKey: 'Owner', costWithValue: 70, costTotal: 100 },
  {
    periodStart: '2026-03-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
  { periodStart: '2026-04-01', subId: 'subA', tagKey: 'Owner', costWithValue: 80, costTotal: 100 },
  {
    periodStart: '2026-04-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
  { periodStart: '2026-05-01', subId: 'subA', tagKey: 'Owner', costWithValue: 85, costTotal: 100 },
  {
    periodStart: '2026-05-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
  { periodStart: '2026-06-01', subId: 'subA', tagKey: 'Owner', costWithValue: 90, costTotal: 100 },
  {
    periodStart: '2026-06-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
];

beforeEach(() => {
  vi.mocked(getMonthlyTagSpend).mockReset();
});

describe('getCoverageEvolution — agg mode', () => {
  it('una sola serie con cobertura por mes', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue(rowsMonthlyOwner());

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '6m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(result.series).toHaveLength(1);
    const pts = result.series[0].points.filter((p) => p.cobertura !== null);
    expect(pts.length).toBe(5);
    expect(pts[0].cobertura).toBeCloseTo(0.6, 2);
    expect(pts[4].cobertura).toBeCloseTo(0.9, 2);
  });

  it('KPIs agg: current, vs previous, vs range start', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue(rowsMonthlyOwner());

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '6m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(result.kpisAgg?.current).toBeCloseTo(0.9, 2);
    expect(result.kpisAgg?.vsPrevious).toBeCloseTo(0.05, 2); // 0.90 - 0.85
    expect(result.kpisAgg?.vsRangeStart).toBeCloseTo(0.3, 2); // 0.90 - 0.60
  });

  it('período con denominador 0 → cobertura null (gap)', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      { periodStart: '2026-04-01', subId: 'subA', tagKey: 'Owner', costWithValue: 0, costTotal: 0 },
      {
        periodStart: '2026-04-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 50,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    const aprPt = result.series[0].points.find((p) => p.periodStart === '2026-04-01');
    expect(aprPt?.cobertura).toBeNull();
  });

  it('contractRequiredKeys vacío + hasContract → series con gaps todo el rango', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: [], // bug TI724 v1 Owner sin values
      hasContract: true,
      today: TODAY,
    });

    expect(result.series).toHaveLength(1);
    expect(result.series[0].points.every((p) => p.cobertura === null)).toBe(true);
    expect(result.kpisAgg?.current).toBeNull();
  });
});

describe('getCoverageEvolution — per-sub mode', () => {
  it('una serie por sub presente en los datos', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 80,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subB',
        tagKey: 'Owner',
        costWithValue: 50,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subB',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 90,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subB',
        tagKey: 'Owner',
        costWithValue: 55,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subB',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'per-sub',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(result.series.length).toBe(2);
    expect(result.kpisPerSub).toHaveLength(2);
    const subA = result.kpisPerSub?.find((k) => k.subId === 'subA');
    expect(subA?.current).toBeCloseTo(0.9, 2);
  });

  it('ignora subAccountId en mode per-sub', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      {
        periodStart: '2026-06-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 90,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subB',
        tagKey: 'Owner',
        costWithValue: 50,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subB',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'per-sub',
      subAccountId: 'subA', // debe ignorarse
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(getMonthlyTagSpend).toHaveBeenCalledWith(
      expect.not.objectContaining({ subAccountId: expect.any(String) }),
    );
  });
});

describe('getCoverageEvolution — clamp warning', () => {
  it('day + 12m → warning de auto-clamp', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([]);
    const { getDailyTagSpend } = await import('@/lib/fabric/queries/tag-coverage-evolution');
    vi.mocked(getDailyTagSpend).mockResolvedValue([]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'day',
      range: '12m',
      selectedKey: 'Owner',
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(result.clampedRange).toEqual({ requested: '12m', effective: '1m' });
    expect(result.warnings).toContain('Granularidad daily limitada a 35 días');
  });
});
```

- [ ] **Step 3.2: Run test, expect FAIL**

Run: `pnpm --filter web vitest run tests/unit/tag-quality-evolution-service.test.ts`
Expected: FAIL "Cannot find module".

- [ ] **Step 3.3: Implementar servicio**

```ts
// apps/web/src/server/services/tag-quality-evolution.ts
import {
  getMonthlyTagSpend,
  getDailyTagSpend,
  type TagSpendRow,
} from '@/lib/fabric/queries/tag-coverage-evolution';
import {
  bucketsForRange,
  periodLabel,
  type Granularity,
  type Range,
} from '@/lib/tag-quality/period-buckets';

export type Mode = 'agg' | 'per-sub';

export interface EvolutionParams {
  tenantId: string;
  granularity: Granularity;
  range: Range;
  selectedKey: string | null;
  mode: Mode;
  subAccountId?: string;
  contractRequiredKeys: string[];
  hasContract: boolean;
  today?: Date;
}

export interface SeriesPoint {
  periodStart: string;
  periodLabel: string;
  cobertura: number | null;
  costTotal: number;
}

export interface Series {
  subId?: string;
  subName?: string;
  points: SeriesPoint[];
}

export interface KpisAgg {
  current: number | null;
  vsPrevious: number | null;
  vsRangeStart: number | null;
}

export interface SubKpi {
  subId: string;
  current: number | null;
  vsPrevious: number | null;
  vsRangeStart: number | null;
}

export interface EvolutionResult {
  series: Series[];
  kpisAgg?: KpisAgg;
  kpisPerSub?: SubKpi[];
  clampedRange?: { requested: Range; effective: Range };
  warnings: string[];
}

function periodStartFor(g: Granularity, isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (g === 'month') {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
  }
  if (g === 'year') {
    return new Date(Date.UTC(d.getUTCFullYear(), 0, 1)).toISOString().slice(0, 10);
  }
  if (g === 'week') {
    const day = d.getUTCDay();
    const diff = (day + 6) % 7;
    const monday = new Date(d);
    monday.setUTCDate(d.getUTCDate() - diff);
    return monday.toISOString().slice(0, 10);
  }
  return isoDate;
}

function computeCoberturaForBucket(
  rowsForBucket: TagSpendRow[],
  keysToAverage: string[],
): { cobertura: number | null; costTotal: number } {
  // costTotal = SUM(costTotal) sobre rows con tag_key in keysToAverage ∪ '_untagged_'
  // cobertura-key = costWithValue(k) / costTotal_bucket
  // cobertura = promedio simple sobre keysToAverage
  const totalForBucket = rowsForBucket
    .filter((r) => keysToAverage.includes(r.tagKey) || r.tagKey === '_untagged_')
    .reduce((s, r) => s + r.costTotal, 0);

  if (totalForBucket === 0) return { cobertura: null, costTotal: 0 };

  const perKey = keysToAverage.map((k) => {
    const costWith = rowsForBucket
      .filter((r) => r.tagKey === k)
      .reduce((s, r) => s + r.costWithValue, 0);
    return costWith / totalForBucket;
  });

  if (perKey.length === 0) return { cobertura: null, costTotal: totalForBucket };
  const avg = perKey.reduce((s, v) => s + v, 0) / perKey.length;
  return { cobertura: avg, costTotal: totalForBucket };
}

function buildSeriesForGroup(
  rowsByPeriod: Map<string, TagSpendRow[]>,
  periods: Date[],
  granularity: Granularity,
  keysToAverage: string[],
): SeriesPoint[] {
  return periods.map((p) => {
    const isoP = p.toISOString().slice(0, 10);
    const rows = rowsByPeriod.get(isoP) ?? [];
    const { cobertura, costTotal } = computeCoberturaForBucket(rows, keysToAverage);
    return {
      periodStart: isoP,
      periodLabel: periodLabel(p, granularity),
      cobertura,
      costTotal,
    };
  });
}

function computeKpisFromPoints(points: SeriesPoint[]): {
  current: number | null;
  vsPrevious: number | null;
  vsRangeStart: number | null;
} {
  const nonNull = points.filter((p) => p.cobertura !== null);
  if (nonNull.length === 0) return { current: null, vsPrevious: null, vsRangeStart: null };

  const current = nonNull[nonNull.length - 1].cobertura;
  const previous = nonNull.length >= 2 ? nonNull[nonNull.length - 2].cobertura : null;
  const start = nonNull[0].cobertura;

  return {
    current,
    vsPrevious: previous !== null && current !== null ? current - previous : null,
    vsRangeStart: start !== null && current !== null ? current - start : null,
  };
}

export async function getCoverageEvolution(params: EvolutionParams): Promise<EvolutionResult> {
  const today = params.today ?? new Date();
  const buckets = bucketsForRange({ granularity: params.granularity, range: params.range, today });

  const warnings: string[] = [];
  let clampedRange: { requested: Range; effective: Range } | undefined;
  if (buckets.clamped) {
    clampedRange = { requested: params.range, effective: buckets.effectiveRange };
    warnings.push('Granularidad daily limitada a 35 días');
  }

  // keysToAverage
  const keysToAverage = params.selectedKey ? [params.selectedKey] : params.contractRequiredKeys;

  // Si no hay nada que promediar y hay contrato (caso TI724 Owner sin values),
  // devolver series con gaps en todos los períodos.
  if (keysToAverage.length === 0 && params.hasContract) {
    const emptyPoints: SeriesPoint[] = buckets.periods.map((p) => ({
      periodStart: p.toISOString().slice(0, 10),
      periodLabel: periodLabel(p, params.granularity),
      cobertura: null,
      costTotal: 0,
    }));
    if (params.mode === 'agg') {
      return {
        series: [{ points: emptyPoints }],
        kpisAgg: { current: null, vsPrevious: null, vsRangeStart: null },
        clampedRange,
        warnings,
      };
    }
    return {
      series: [{ subId: '__empty__', points: emptyPoints }],
      kpisPerSub: [],
      clampedRange,
      warnings,
    };
  }

  // Fetch raw spend rows
  const fetcher =
    params.granularity === 'month' || params.granularity === 'year'
      ? getMonthlyTagSpend
      : getDailyTagSpend;

  const queryKeys = params.selectedKey ? [params.selectedKey] : params.contractRequiredKeys;

  const queryArgs = {
    contractKeys: queryKeys,
    startISO: buckets.start.toISOString().slice(0, 10),
    endISO: buckets.end.toISOString().slice(0, 10),
    ...(params.mode === 'agg' && params.subAccountId ? { subAccountId: params.subAccountId } : {}),
  };

  const rawRows = await fetcher(queryArgs);

  // Group rows por periodStart (alineado a bucket) + opcionalmente subId
  if (params.mode === 'agg') {
    const rowsByPeriod = new Map<string, TagSpendRow[]>();
    for (const r of rawRows) {
      const bucketISO = periodStartFor(params.granularity, r.periodStart);
      const list = rowsByPeriod.get(bucketISO) ?? [];
      list.push(r);
      rowsByPeriod.set(bucketISO, list);
    }

    const points = buildSeriesForGroup(
      rowsByPeriod,
      buckets.periods,
      params.granularity,
      keysToAverage,
    );
    return {
      series: [{ points }],
      kpisAgg: computeKpisFromPoints(points),
      clampedRange,
      warnings,
    };
  }

  // per-sub
  const subIds = Array.from(new Set(rawRows.map((r) => r.subId)));
  const rowsBySub = new Map<string, TagSpendRow[]>();
  for (const r of rawRows) {
    const list = rowsBySub.get(r.subId) ?? [];
    list.push(r);
    rowsBySub.set(r.subId, list);
  }

  const series: Series[] = [];
  const kpisPerSub: SubKpi[] = [];

  for (const subId of subIds) {
    const subRows = rowsBySub.get(subId) ?? [];
    const rowsByPeriod = new Map<string, TagSpendRow[]>();
    for (const r of subRows) {
      const bucketISO = periodStartFor(params.granularity, r.periodStart);
      const list = rowsByPeriod.get(bucketISO) ?? [];
      list.push(r);
      rowsByPeriod.set(bucketISO, list);
    }
    const points = buildSeriesForGroup(
      rowsByPeriod,
      buckets.periods,
      params.granularity,
      keysToAverage,
    );
    series.push({ subId, subName: subId, points });
    const kpis = computeKpisFromPoints(points);
    kpisPerSub.push({ subId, ...kpis });
  }

  return { series, kpisPerSub, clampedRange, warnings };
}
```

- [ ] **Step 3.4: Run test, expect PASS**

Run: `pnpm --filter web vitest run tests/unit/tag-quality-evolution-service.test.ts`
Expected: All tests pass.

- [ ] **Step 3.5: Commit**

```bash
git add apps/web/src/server/services/tag-quality-evolution.ts apps/web/tests/unit/tag-quality-evolution-service.test.ts
git commit -m "feat(tag-quality): service de evolución (pivot + KPIs comparativos)"
```

---

## Task 4: Componente toggle Explorador / Evolución

**Files:**

- Create: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/coverage-view-toggle.tsx`

**Contract:**

```tsx
'use client';

interface Props {
  current: 'explorer' | 'evolution';
}

export function CoverageViewToggle({ current }: Props): JSX.Element;
```

Render dos botones tipo segmented control. URL state vía nuqs `?view=explorer|evolution`. Default = `explorer` (sin param en URL).

- [ ] **Step 4.1: Implementar componente**

```tsx
// apps/web/src/app/(dashboard)/tag-quality/coverage/_components/coverage-view-toggle.tsx
'use client';

import { useQueryState } from 'nuqs';

type View = 'explorer' | 'evolution';

interface Props {
  current: View;
}

export function CoverageViewToggle({ current }: Props) {
  const [, setView] = useQueryState('view', { shallow: false });

  const setExplorer = () => setView(null); // null elimina el param → default
  const setEvolution = () => setView('evolution');

  const baseBtn = 'px-3 py-1.5 text-sm font-medium rounded-md transition-colors';
  const active = 'bg-primary text-primary-foreground shadow-sm';
  const inactive = 'bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground';

  return (
    <div
      role="tablist"
      aria-label="Vista de cobertura"
      className="bg-card inline-flex items-center gap-1 rounded-lg border p-1"
    >
      <button
        role="tab"
        aria-selected={current === 'explorer'}
        onClick={setExplorer}
        className={`${baseBtn} ${current === 'explorer' ? active : inactive}`}
      >
        Explorador
      </button>
      <button
        role="tab"
        aria-selected={current === 'evolution'}
        onClick={setEvolution}
        className={`${baseBtn} ${current === 'evolution' ? active : inactive}`}
      >
        Evolución
      </button>
    </div>
  );
}
```

- [ ] **Step 4.2: Verificar build typecheck**

Run: `pnpm --filter web typecheck`
Expected: No errors related to new file.

- [ ] **Step 4.3: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/coverage/_components/coverage-view-toggle.tsx
git commit -m "feat(tag-quality): toggle Explorador/Evolución en /coverage"
```

---

## Task 5: Componente EvolutionView (controles + chart + tabla)

**Files:**

- Create: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx`

**Contract:**

```tsx
'use client';

interface Props {
  result: EvolutionResult;
  contractKeyNames: string[];
  hasContract: boolean;
  defaultExplorerKey: string | null;
}

export function EvolutionView(props: Props): JSX.Element;
```

Recibe el resultado pre-computado del server. Controles (granularidad / rango / key / vista) actualizan URL via nuqs y disparan re-render del server component.

Render:

1. Controles arriba (granularidad toggle, rango toggle, key dropdown reusado del Plan 2.6, vista toggle Agregado/Por sub).
2. Banner ámbar si `result.warnings` no está vacío.
3. Recharts `LineChart` con `series` (1 o N líneas).
4. KPIs comparativos abajo: en modo agg = bloque con 3 números; en modo per-sub = tabla compacta.

- [ ] **Step 5.1: Crear test del componente**

```tsx
// apps/web/tests/unit/evolution-view.test.tsx
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { EvolutionResult } from '@/server/services/tag-quality-evolution';

vi.mock('nuqs', () => ({
  useQueryState: () => [null, vi.fn()],
  useQueryStates: () => [{}, vi.fn()],
}));

vi.mock('@/components/tag-quality/coverage-key-dropdown', () => ({
  CoverageKeyDropdown: () => <div data-testid="key-dropdown" />,
}));

vi.mock('recharts', async () => {
  const Stub = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    LineChart: Stub,
    Line: () => null,
    CartesianGrid: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    Legend: () => null,
    ResponsiveContainer: Stub,
  };
});

import { EvolutionView } from '@/app/(dashboard)/tag-quality/coverage/_components/evolution-view';

const aggResult: EvolutionResult = {
  series: [
    {
      points: [
        { periodStart: '2026-05-01', periodLabel: 'may 2026', cobertura: 0.85, costTotal: 1000 },
        { periodStart: '2026-06-01', periodLabel: 'jun 2026', cobertura: 0.9, costTotal: 1100 },
      ],
    },
  ],
  kpisAgg: { current: 0.9, vsPrevious: 0.05, vsRangeStart: 0.05 },
  warnings: [],
};

describe('EvolutionView', () => {
  it('renderiza KPIs agg con porcentajes', () => {
    render(
      <EvolutionView
        result={aggResult}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
      />,
    );
    expect(screen.getByText(/90%/)).toBeTruthy();
    expect(screen.getByText(/\+5 pp/)).toBeTruthy();
  });

  it('renderiza tabla cuando mode per-sub (kpisPerSub presente)', () => {
    const perSubResult: EvolutionResult = {
      series: [
        { subId: 'subA', subName: 'subA', points: [] },
        { subId: 'subB', subName: 'subB', points: [] },
      ],
      kpisPerSub: [
        { subId: 'subA', current: 0.91, vsPrevious: 0.01, vsRangeStart: 0.08 },
        { subId: 'subB', current: 0.55, vsPrevious: 0.03, vsRangeStart: -0.02 },
      ],
      warnings: [],
    };
    render(
      <EvolutionView
        result={perSubResult}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
      />,
    );
    expect(screen.getByText(/subA/)).toBeTruthy();
    expect(screen.getByText(/subB/)).toBeTruthy();
    expect(screen.getByText(/91%/)).toBeTruthy();
    expect(screen.getByText(/-2 pp/)).toBeTruthy();
  });

  it('renderiza warning de auto-clamp', () => {
    const clamped: EvolutionResult = {
      ...aggResult,
      warnings: ['Granularidad daily limitada a 35 días'],
      clampedRange: { requested: '12m', effective: '1m' },
    };
    render(
      <EvolutionView
        result={clamped}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
      />,
    );
    expect(screen.getByText(/limitada a 35 días/i)).toBeTruthy();
  });

  it('muestra "—" cuando KPI agg es null (contrato sin values usables)', () => {
    const nullResult: EvolutionResult = {
      series: [
        {
          points: [
            { periodStart: '2026-06-01', periodLabel: 'jun 2026', cobertura: null, costTotal: 0 },
          ],
        },
      ],
      kpisAgg: { current: null, vsPrevious: null, vsRangeStart: null },
      warnings: [],
    };
    render(
      <EvolutionView
        result={nullResult}
        contractKeyNames={['Owner']}
        hasContract={true}
        defaultExplorerKey="Owner"
      />,
    );
    // El bloque KPI agg muestra al menos un "—"
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 5.2: Run test, expect FAIL**

Run: `pnpm --filter web vitest run tests/unit/evolution-view.test.tsx`
Expected: FAIL "Cannot find module".

- [ ] **Step 5.3: Implementar componente**

```tsx
// apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx
'use client';

import { useQueryStates } from 'nuqs';
import { parseAsString } from 'nuqs';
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
import { CoverageKeyDropdown } from '@/components/tag-quality/coverage-key-dropdown';
import type { EvolutionResult } from '@/server/services/tag-quality-evolution';

interface Props {
  result: EvolutionResult;
  contractKeyNames: string[];
  hasContract: boolean;
  defaultExplorerKey: string | null;
}

const GRANULARITIES: Array<{ value: 'day' | 'week' | 'month' | 'year'; label: string }> = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
];

const RANGES: Array<{ value: '1m' | '3m' | '6m' | '12m' | 'all'; label: string }> = [
  { value: '1m', label: '1m' },
  { value: '3m', label: '3m' },
  { value: '6m', label: '6m' },
  { value: '12m', label: '12m' },
  { value: 'all', label: 'Todo' },
];

const LINE_COLORS = [
  '#2563eb',
  '#16a34a',
  '#dc2626',
  '#9333ea',
  '#ea580c',
  '#0891b2',
  '#ca8a04',
  '#be185d',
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

  const isPerSub = params.mode === 'per-sub';

  // Tabular data para el chart: filas = períodos, una columna por serie
  const chartRows = (() => {
    if (result.series.length === 0) return [];
    const allPeriods = result.series[0].points.map((p) => p.periodStart);
    return allPeriods.map((periodStart, idx) => {
      const row: Record<string, number | string | null> = {
        periodStart,
        label: result.series[0].points[idx].periodLabel,
      };
      result.series.forEach((s, sIdx) => {
        const key = s.subId ?? 'agg';
        const point = s.points[idx];
        row[key] =
          point?.cobertura !== null && point?.cobertura !== undefined
            ? point.cobertura * 100
            : null;
      });
      return row;
    });
  })();

  return (
    <div className="space-y-6">
      {/* Controles */}
      <div className="bg-card flex flex-wrap gap-4 rounded-xl border p-4">
        <div className="flex flex-col gap-1">
          <label className="text-muted-foreground text-xs font-medium">Granularidad</label>
          <div className="inline-flex gap-1 rounded-md border p-1">
            {GRANULARITIES.map((g) => (
              <button
                key={g.value}
                onClick={() => setParams({ gran: g.value })}
                className={`rounded px-2 py-1 text-xs ${params.gran === g.value ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-muted-foreground text-xs font-medium">Rango</label>
          <div className="inline-flex gap-1 rounded-md border p-1">
            {RANGES.map((r) => (
              <button
                key={r.value}
                onClick={() => setParams({ range: r.value })}
                className={`rounded px-2 py-1 text-xs ${params.range === r.value ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-muted-foreground text-xs font-medium">Key</label>
          <CoverageKeyDropdown
            contractKeys={contractKeyNames}
            defaultSelected={defaultExplorerKey ?? undefined}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-muted-foreground text-xs font-medium">Vista</label>
          <div className="inline-flex gap-1 rounded-md border p-1">
            <button
              onClick={() => setParams({ mode: 'agg' })}
              className={`rounded px-2 py-1 text-xs ${!isPerSub ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            >
              Agregado
            </button>
            <button
              onClick={() => setParams({ mode: 'per-sub' })}
              className={`rounded px-2 py-1 text-xs ${isPerSub ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            >
              Por sub
            </button>
          </div>
        </div>
      </div>

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900/40 dark:bg-amber-950/30">
          {result.warnings.map((w) => (
            <p key={w} className="text-amber-900 dark:text-amber-100">
              {w}
            </p>
          ))}
        </div>
      )}

      {/* Chart */}
      <div className="bg-card rounded-xl border p-4">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="label" className="text-xs" />
              <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} className="text-xs" />
              <Tooltip
                formatter={(value: number | string | null) =>
                  value === null || value === undefined ? '—' : `${Math.round(Number(value))}%`
                }
              />
              {isPerSub && <Legend />}
              {result.series.map((s, idx) => {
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
          </ResponsiveContainer>
        </div>
      </div>

      {/* KPIs */}
      {!isPerSub && result.kpisAgg && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="bg-card rounded-xl border p-4">
            <p className="text-muted-foreground text-xs">Cobertura actual</p>
            <p className="mt-1 text-2xl font-semibold">{fmtPct(result.kpisAgg.current)}</p>
          </div>
          <div className="bg-card rounded-xl border p-4">
            <p className="text-muted-foreground text-xs">vs período anterior</p>
            <p className="mt-1 text-2xl font-semibold">{fmtPp(result.kpisAgg.vsPrevious)}</p>
          </div>
          <div className="bg-card rounded-xl border p-4">
            <p className="text-muted-foreground text-xs">vs inicio del rango</p>
            <p className="mt-1 text-2xl font-semibold">{fmtPp(result.kpisAgg.vsRangeStart)}</p>
          </div>
        </div>
      )}

      {isPerSub && result.kpisPerSub && (
        <div className="bg-card rounded-xl border">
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
                  <td className="px-4 py-2 font-mono text-xs">{k.subId}</td>
                  <td className="px-4 py-2 text-right">{fmtPct(k.current)}</td>
                  <td className="px-4 py-2 text-right">{fmtPp(k.vsPrevious)}</td>
                  <td className="px-4 py-2 text-right">{fmtPp(k.vsRangeStart)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 5.4: Run test, expect PASS**

Run: `pnpm --filter web vitest run tests/unit/evolution-view.test.tsx`
Expected: All tests pass.

- [ ] **Step 5.5: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/coverage/_components/evolution-view.tsx apps/web/tests/unit/evolution-view.test.tsx
git commit -m "feat(tag-quality): EvolutionView con Recharts + KPIs comparativos"
```

---

## Task 6: Integrar en `coverage/page.tsx`

**Files:**

- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`

**Cambios:**

1. Leer `?view=` del searchParams.
2. Si `view === 'evolution'`: leer `?gran`, `?range`, `?mode`, `?sub` y llamar `getCoverageEvolution`. Renderizar `<EvolutionView>`.
3. Si no: renderizar bloque actual (Explorador) intacto.
4. En ambos casos, mostrar `<CoverageViewToggle>` arriba.

- [ ] **Step 6.1: Modificar page.tsx**

```tsx
// apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx
import { resolveTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { getActiveContract } from '@/server/services/tag-contract';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { ByTagView, type NonContractMetric } from './_components/by-tag-view';
import { CoverageViewToggle } from './_components/coverage-view-toggle';
import { EvolutionView } from './_components/evolution-view';
import { firstOfMonth, dateLit } from '@/lib/util/sql-dates';
import { getSingleKeyCoverage } from '@/lib/fabric/queries/tag-coverage';
import { resolveSelectedKey } from '@/lib/tag-quality/resolve-selected-key';
import { getCoverageEvolution } from '@/server/services/tag-quality-evolution';
import type { Granularity, Range } from '@/lib/tag-quality/period-buckets';
import type { Mode } from '@/server/services/tag-quality-evolution';
import Link from 'next/link';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickStr(v: string | string[] | undefined): string | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

const GRANULARITIES: Granularity[] = ['day', 'week', 'month', 'year'];
const RANGES: Range[] = ['1m', '3m', '6m', '12m', 'all'];
const MODES: Mode[] = ['agg', 'per-sub'];

function pickEnum<T extends string>(
  v: string | string[] | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  const s = pickStr(v);
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : fallback;
}

export default async function TagQualityCoveragePage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const tenantId = resolveTenantId();
  const subFilter = pickStr(sp.sub);
  const view = pickStr(sp.view) === 'evolution' ? 'evolution' : 'explorer';

  const [metrics, contract] = await Promise.all([
    getTagQualityMetrics(tenantId, { subAccountId: subFilter ?? undefined }),
    getActiveContract(tenantId),
  ]);

  const contractKeyNames = contract?.keys.map((k) => k.name) ?? [];
  const hasContract = contractKeyNames.length > 0;
  const currency = filters.cur || 'USD';

  // Las keys que entran al promedio simple del contrato:
  // las requeridas que el motor de Plan 2.6 marcó como usables (es decir,
  // las que aparecen en metrics.byKey con cobertura no-null y vienen del contrato).
  const contractRequiredKeys = (contract?.keys ?? [])
    .filter((k) => k.isRequired)
    .map((k) => k.name)
    .filter((k) => metrics.byKey.some((bk) => bk.key === k && bk.cobertura !== null));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Cobertura</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {view === 'evolution'
            ? 'Cómo evoluciona la cobertura en el tiempo.'
            : hasContract
              ? 'Explore la cobertura del contrato y haga drill-down por key.'
              : 'Explore qué porcentaje del costo tiene cada key.'}
        </p>
      </header>

      <CoverageViewToggle current={view} />

      {!hasContract && view === 'explorer' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900/40 dark:bg-amber-950/30">
          <p className="font-medium">Firme el contrato para habilitar métricas estratégicas.</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Por ahora se muestra cobertura por la key con más costo detectada en los datos del
            tenant. Es un proxy exploratorio.{' '}
            <Link
              href="/tag-quality/contract/edit"
              className="text-primary underline-offset-4 hover:underline"
            >
              Firmar contrato →
            </Link>
          </p>
        </div>
      )}

      <ContractWarningBanner warnings={metrics.warnings} />

      {view === 'evolution' ? (
        <EvolutionEntry
          tenantId={tenantId}
          sp={sp}
          contractKeyNames={contractKeyNames}
          contractRequiredKeys={contractRequiredKeys}
          hasContract={hasContract}
          defaultExplorerKey={metrics.defaultExplorerKey}
          subFilter={subFilter}
        />
      ) : (
        <ExplorerEntry
          metrics={metrics}
          contractKeyNames={contractKeyNames}
          currency={currency}
          hasContract={hasContract}
          sp={sp}
          subFilter={subFilter}
        />
      )}
    </div>
  );
}

async function EvolutionEntry({
  tenantId,
  sp,
  contractKeyNames,
  contractRequiredKeys,
  hasContract,
  defaultExplorerKey,
  subFilter,
}: {
  tenantId: string;
  sp: Record<string, string | string[] | undefined>;
  contractKeyNames: string[];
  contractRequiredKeys: string[];
  hasContract: boolean;
  defaultExplorerKey: string | null;
  subFilter: string | null;
}) {
  const granularity = pickEnum<Granularity>(sp.gran, GRANULARITIES, 'month');
  const range = pickEnum<Range>(sp.range, RANGES, '6m');
  const mode = pickEnum<Mode>(sp.mode, MODES, 'agg');
  const urlKey = pickStr(sp.key);
  // Reusa la misma resolución que el Explorador: con contrato y sin urlKey, null = agregado.
  const selectedKey = resolveSelectedKey({
    urlKey,
    hasContract,
    defaultExplorerKey,
  });

  const result = await getCoverageEvolution({
    tenantId,
    granularity,
    range,
    selectedKey,
    mode,
    subAccountId: mode === 'agg' ? (subFilter ?? undefined) : undefined,
    contractRequiredKeys,
    hasContract,
  });

  return (
    <EvolutionView
      result={result}
      contractKeyNames={contractKeyNames}
      hasContract={hasContract}
      defaultExplorerKey={defaultExplorerKey}
    />
  );
}

async function ExplorerEntry({
  metrics,
  contractKeyNames,
  currency,
  hasContract,
  sp,
  subFilter,
}: {
  metrics: Awaited<ReturnType<typeof getTagQualityMetrics>>;
  contractKeyNames: string[];
  currency: string;
  hasContract: boolean;
  sp: Record<string, string | string[] | undefined>;
  subFilter: string | null;
}) {
  const urlKey = pickStr(sp.key);
  const selectedKey = resolveSelectedKey({
    urlKey,
    hasContract,
    defaultExplorerKey: metrics.defaultExplorerKey,
  });

  let nonContractMetric: NonContractMetric | null = null;
  if (selectedKey && !contractKeyNames.includes(selectedKey)) {
    try {
      const single = await getSingleKeyCoverage({
        keyName: selectedKey,
        monthStartISO: dateLit(firstOfMonth()),
        subAccountId: subFilter ?? undefined,
      });
      nonContractMetric = { key: selectedKey, ...single };
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      const isValidationError =
        msg.includes('Unsafe tag key for SQL interpolation') ||
        msg.includes('monthStartISO debe ser YYYY-MM-DD');
      if (!isValidationError) throw e;
      nonContractMetric = null;
    }
  }

  return (
    <ByTagView
      byKey={metrics.byKey}
      contractKeyNames={contractKeyNames}
      selectedKey={selectedKey}
      currency={currency}
      nonContractMetric={nonContractMetric}
      coberturaContrato={metrics.cobertura}
      hasContract={hasContract}
      defaultExplorerKey={metrics.defaultExplorerKey}
    />
  );
}
```

- [ ] **Step 6.2: Verificar typecheck**

Run: `pnpm --filter web typecheck`
Expected: Sin errores.

- [ ] **Step 6.3: Verificar baseline tests sigue verde**

Run: `pnpm --filter web vitest run`
Expected: 290+ tests passed, 0 failed (266 baseline + ~24 nuevos del Plan 2.8).

- [ ] **Step 6.4: Verificar build Next.js completo**

Run: `pnpm --filter web build`
Expected: Build OK. Sin errores de RSC boundary. **CRÍTICO** (memoria `feedback_next16_build_check`).

- [ ] **Step 6.5: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/coverage/page.tsx
git commit -m "feat(tag-quality): cablear EvolutionView en /coverage detrás de ?view=evolution"
```

---

## Task 7: Verificar guardia copy-no-voseo + smoke local con USE_FAKE_DATA

**Files:**

- (verificación, sin cambios)

- [ ] **Step 7.1: Run guardia copy-no-voseo**

Run: `pnpm --filter web vitest run tests/unit/copy-no-voseo.test.ts`
Expected: PASS. El test escanea los nuevos archivos `evolution-view.tsx` y `coverage-view-toggle.tsx` automáticamente.

Si falla: revisar el copy de los archivos UI nuevos. Términos prohibidos: "elegí", "firmá", "empezá", "querés", "tu contrato", "tu tenant", etc. (ver `copy-no-voseo.test.ts` para la lista completa).

- [ ] **Step 7.2: Smoke local con datos fake**

```bash
USE_FAKE_DATA=true pnpm --filter web dev
```

Abrir `http://localhost:3000/tag-quality/coverage`:

1. Confirmar toggle `[Explorador] [Evolución]` visible arriba.
2. Click Evolución → URL pasa a `?view=evolution`. Render del gráfico con datos fake.
3. Cambiar granularidad → re-render server.
4. Cambiar a "Por sub" → multi-línea + tabla compacta.
5. Volver a Explorador → bloque ByTagView intacto.

- [ ] **Step 7.3: Documentar smoke en plan**

Marcar Task 7 como completada con nota: "Smoke local OK con USE_FAKE_DATA=true en commit X".

---

## Task 8: Actualizar `docs/STATE.md` y MEMORY (post-merge, fuera de worktree)

**Files:**

- Modify: `docs/STATE.md` (sección "Features en producción", fila "Analítica de Tags").
- Modify: `~/.claude/projects/-Users-juanperez-FinAiOps/memory/project_tag_quality_plan1_live_state.md` — agregar sección "Cambios introducidos por Plan 2.8".

**Nota:** Estas actualizaciones se hacen **después del merge a main + deploy + smoke en prod**, no en el worktree del feature. La sección de Task 8 acá es el recordatorio de qué actualizar, no parte del PR.

Contenido a agregar en MEMORY:

```markdown
### Cambios introducidos por Plan 2.8 (squash commit `XXXXXXX`, PR #14 — 2026-06-02)

1. **Sub-tab Evolución dentro de /tag-quality/coverage** — toggle `[Explorador] [Evolución]` arriba (nuqs `?view=evolution`). Default = Explorador.
2. **Controles**: granularidad (día / semana / mes / año, default mes), rango (1m / 3m / 6m / 12m / todo, default 6m), key (reusa CoverageKeyDropdown del Plan 2.6), vista (Agregado / Por sub).
3. **Multi-línea por sub**: toggle `[Agregado] [Por sub]` ignora filtro `?sub=` cuando per-sub.
4. **KPIs comparativos**: en agg, 3 cards (actual / vs período anterior en pp / vs inicio rango en pp). En per-sub, tabla compacta `Sub | Actual | vs ant | vs inicio`.
5. **Auto-clamp**: granularidad día/semana con rango > 35d → clamp a 35d con warning.
6. **Sin DB nueva, sin Anthropic, sin schema migration**. Lee `monthly_spend_by_tag` (mes/año) y `daily_spend_by_tag` (semana/día).
7. **Slot reservado para línea Calidad**: el componente acepta `series[]`. Plan 2.9 agrega segunda serie sin tocar layout.
8. **Archivos nuevos**: `apps/web/src/lib/tag-quality/period-buckets.ts`, `apps/web/src/lib/fabric/queries/tag-coverage-evolution.ts`, `apps/web/src/server/services/tag-quality-evolution.ts`, `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/coverage-view-toggle.tsx`, `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx`.
9. Baseline tests post-2.8 = **~290 passed** (266 + 24 nuevos).
```

Contenido a agregar en STATE.md (fila "Analítica de Tags"):

> "Resumen + Cobertura (Explorador + sub-tab Evolución desde Plan 2.8) + Contrato."

---

## Self-Review

- [x] **Spec coverage**: cada decisión cerrada en el brainstorm (ubicación, defaults, KPIs, multi-línea, slot Calidad, KPIs por sub) está cubierta en al menos una tarea. Edge cases del spec (contrato sin values usables, denominador 0, auto-clamp daily, filtro sub en per-sub) están testeados en Task 3 + Task 5.

- [x] **Placeholder scan**: ningún "TBD" / "TODO" en steps. Código completo en cada step que toca código. Test names + assertions concretas.

- [x] **Type consistency**: `EvolutionResult`, `EvolutionParams`, `Series`, `SeriesPoint`, `KpisAgg`, `SubKpi` definidos en Task 3 y reusados en Task 5 + Task 6 sin renombrar. `Granularity` y `Range` viajan desde Task 1 → Task 3 → Task 6 con el mismo nombre. `Mode = 'agg' | 'per-sub'` consistente en todos los call-sites.

- [x] **TDD**: cada tarea de lógica (1, 2, 3, 5) sigue test-first → fail → impl → pass → commit. Tareas 4 y 6 son UI thin y wiring — no necesitan TDD por separado; 4 valida vía typecheck, 6 valida vía build completo + integration via Task 7.

- [x] **Memoria critical respetada**: `feedback_tsql_boolean_literals` (Step 2.1 test explícito), `project_finaiops_commercial` (Step 7.1 guardia copy), `feedback_next16_build_check` (Step 6.4), `feedback_nuqs_shallow_false` (Step 4.1 y 5.3 con `shallow: false`), `feedback_worktree_baseref_local_commits_lost` (push antes de EnterWorktree — gestionado por tarea organizacional #5 del plan global, no de este plan TDD).
