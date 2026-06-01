# Tag Quality Plan 2.6 — Cobertura re-modelada

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-modelar **solo Cobertura** según el modelo cerrado con el cliente. AND estricto → promedio simple sobre keys requeridas. Pestaña Cobertura se vuelve un explorador único con drill-down por key + estados con/sin contrato. Pill Calidad pasa a placeholder "Próximamente". **NO se toca Calidad** — eso es Plan 2.7.

**Architecture:**

- **`aggregateMetrics`** cambia el cálculo del agregado tenant y por-sub de `cost_covered / cost_total` (AND estricto) a `promedio_simple(byKey[k].cobertura | k.isRequired)` para keys con `hasUsableValues===true`. Si 0 keys requeridas → `cobertura = null`. La columna `cost_covered` del SQL queda sin uso (no la borramos para mantener compat; Plan 2.8 puede decidir).
- **Explorador único** en `/tag-quality/coverage`: se eliminan los sub-views `matrix` y `compliance`. Solo queda el branch del actual `view=by-tag` re-presentado como el único modo. Las pestañas (`CoverageTabs`) se borran o se reemplazan por un title minimal.
- **Estado sin contrato**: la página detecta `!hasContract` y muestra banner + pre-selecciona la key con mayor costo del tenant (vía `getDetectedTagKeys({ limit: 1 })`). El usuario puede cambiar la key vía dropdown.
- **Pill Calidad placeholder**: `QualityCoveragePills` ignora `metrics.calidad` y renderiza un texto "Próximamente" con tooltip "Disponible en próxima entrega" en su lugar. Plan 2.7 reintroduce el cómputo correcto.
- **`metrics.calidad` y `bySub.calidad`** se preservan en el shape (compat) — el cálculo subyacente no se borra hasta que Plan 2.7 lo reemplace. Solo cambia qué muestra la UI.

**Tech Stack:** Next.js 16 (RSC), Vitest, nuqs, Fabric T-SQL via `fabricQuery`, Tailwind, shadcn/ui. **Sin Anthropic.**

---

## Task 0: Baseline y worktree

**Files:**

- N/A (workspace setup)

- [ ] **Step 1: Verificar main pusheado**

Desde `/Users/juanperez/FinAiOps`:

```bash
git status -sb
git log origin/main..HEAD --oneline
```

Expected: `## main...origin/main` (vacío) y log vacío. Si hay commits locales no pusheados, hacer `git push origin main` antes de continuar (memoria `feedback_worktree_baseref_local_commits_lost`).

- [ ] **Step 2: Crear worktree aislado**

Invocar la skill `superpowers:using-git-worktrees`. Nombre sugerido: `tag-quality-plan-2-6`. Base: `main`.

- [ ] **Step 3: Baseline tests dentro del worktree**

```bash
pnpm --filter web test
```

Anotar el total de tests pasando.

---

## Task 1: Refactor `aggregateMetrics.cobertura` (tenant + bySub) a promedio simple

**Files:**

- Modify: `apps/web/src/server/services/tag-quality-metrics.ts:51-145` (la función `aggregateMetrics`)
- Modify: `apps/web/tests/unit/tag-quality-metrics.test.ts` (tests existentes de Cobertura + tests nuevos)

- [ ] **Step 1: Escribir tests que fallan**

Editar `apps/web/tests/unit/tag-quality-metrics.test.ts`. Agregar dentro del `describe('aggregateMetrics', ...)` los siguientes tests nuevos:

```typescript
it('cobertura del tenant = promedio simple de byKey[k].cobertura para required keys con values usables', () => {
  const contract: Contract = {
    ...baseContract,
    keys: [
      { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
      { name: 'CostCenter', isRequired: true, values: [{ name: 'CC1', isOpenSet: false }] },
      { name: 'Owner', isRequired: false, values: [{ name: 'x', isOpenSet: false }] },
    ],
  };
  // Una sub con: total=$1000, Env presente en $900 (90%), CC presente en $500 (50%), Owner $200.
  const m = aggregateMetrics({
    contract,
    subs,
    rows: [
      {
        SubAccountId: 'sub-a',
        cost_present_Environment: 900,
        cost_canonical_Environment: 900,
        cost_present_CostCenter: 500,
        cost_canonical_CostCenter: 500,
        cost_present_Owner: 200,
        cost_canonical_Owner: 200,
        cost_covered: 0, // ignorado por la nueva fórmula
        cost_total: 1000,
      },
    ],
  });
  // Promedio simple de Env (0.9) y CC (0.5) sobre 2 keys requeridas = 0.7.
  // Owner NO entra (no required).
  expect(m.cobertura).toBeCloseTo(0.7, 4);
});

it('cobertura por sub = promedio simple (mismo cálculo, distinto scope)', () => {
  const contract: Contract = {
    ...baseContract,
    keys: [
      { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
      { name: 'CostCenter', isRequired: true, values: [{ name: 'CC1', isOpenSet: false }] },
    ],
  };
  const m = aggregateMetrics({
    contract,
    subs,
    rows: [
      {
        SubAccountId: 'sub-a',
        cost_present_Environment: 800,
        cost_canonical_Environment: 800,
        cost_present_CostCenter: 200,
        cost_canonical_CostCenter: 200,
        cost_covered: 0,
        cost_total: 1000,
      },
      {
        SubAccountId: 'sub-b',
        cost_present_Environment: 400,
        cost_canonical_Environment: 400,
        cost_present_CostCenter: 600,
        cost_canonical_CostCenter: 600,
        cost_covered: 0,
        cost_total: 1000,
      },
    ],
  });
  // sub-a: Env=0.8, CC=0.2 → promedio = 0.5
  // sub-b: Env=0.4, CC=0.6 → promedio = 0.5
  expect(m.bySub.find((s) => s.subId === 'sub-a')?.cobertura).toBeCloseTo(0.5, 4);
  expect(m.bySub.find((s) => s.subId === 'sub-b')?.cobertura).toBeCloseTo(0.5, 4);
  // tenant = promedio simple sobre las 2 keys requeridas a nivel agregado:
  // Env present_total = 1200/2000 = 0.6; CC = 800/2000 = 0.4 → promedio = 0.5
  expect(m.cobertura).toBeCloseTo(0.5, 4);
});

it('cobertura = null cuando 0 keys requeridas con values usables', () => {
  const contract: Contract = {
    ...baseContract,
    keys: [
      { name: 'Owner', isRequired: false, values: [{ name: 'x', isOpenSet: false }] }, // opcional
    ],
  };
  const m = aggregateMetrics({
    contract,
    subs,
    rows: [
      {
        SubAccountId: 'sub-a',
        cost_present_Owner: 500,
        cost_canonical_Owner: 500,
        cost_covered: 0,
        cost_total: 1000,
      },
    ],
  });
  expect(m.cobertura).toBeNull();
  expect(m.bySub[0]!.cobertura).toBeNull();
});

it('cobertura excluye required keys sin values usables del promedio', () => {
  const contract: Contract = {
    ...baseContract,
    keys: [
      // Owner required, sin values usables (caso real del cliente)
      { name: 'Owner', isRequired: true, values: [{ name: '', isOpenSet: false }] },
      // Environment required, con values usables
      { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
    ],
  };
  const m = aggregateMetrics({
    contract,
    subs,
    rows: [
      {
        SubAccountId: 'sub-a',
        cost_present_Owner: 100, // Owner presente al 10%
        cost_canonical_Owner: 100,
        cost_present_Environment: 800, // Env presente al 80%
        cost_canonical_Environment: 800,
        cost_covered: 0,
        cost_total: 1000,
      },
    ],
  });
  // Solo Env (con values usables) entra al promedio → 0.8
  expect(m.cobertura).toBeCloseTo(0.8, 4);
});
```

**Importante:** los tests EXISTENTES que verifican `cobertura` con la fórmula vieja (AND estricto vía `cost_covered / cost_total`) van a fallar. Hay que **modificarlos o eliminarlos** para alinearse al nuevo modelo. Buscarlos con:

```bash
grep -n "cobertura" apps/web/tests/unit/tag-quality-metrics.test.ts
```

Para cada test viejo que asuma AND estricto, recalcular el expected con promedio simple. Si el test era genérico de smoke (`cobertura > 0`), puede dejarse intacto.

- [ ] **Step 2: Correr tests para verificar que fallan**

```bash
pnpm --filter web test tag-quality-metrics
```

Expected: los 4 nuevos fallan + 1-N viejos fallan (los que asumían AND estricto). Anotar cuántos fallaron.

- [ ] **Step 3: Implementar el fix en `aggregateMetrics`**

Editar `apps/web/src/server/services/tag-quality-metrics.ts`. El refactor toca 3 zonas:

**3a) Reemplazar el cálculo de `bySub.cobertura`** (línea ~81). Hoy:

```typescript
return {
  subId: String(r.SubAccountId),
  subName: subName.get(String(r.SubAccountId)) ?? String(r.SubAccountId),
  calidad,
  cobertura: total === 0 ? 0 : covered / total,
  costMonth: total,
};
```

Cambiar el cálculo de `cobertura` (manteniendo el resto). Antes del `return` agregar:

```typescript
// Cobertura por sub = promedio simple de Cobertura-key(k) para keys requeridas con values usables.
// Mismo cálculo que el agregado del tenant, distinto scope (esta sub).
const coberturaKeys = contract.keys.filter((k) => k.isRequired && hasUsableValues(k.values));
const coberturaRatios: number[] = [];
for (const k of coberturaKeys) {
  const present = Number(r[`cost_present_${sanitize(k.name)}`]) || 0;
  coberturaRatios.push(total === 0 ? 0 : present / total);
}
const cobertura =
  coberturaRatios.length === 0
    ? null
    : coberturaRatios.reduce((a, b) => a + b, 0) / coberturaRatios.length;
```

Y reemplazar el campo `cobertura: total === 0 ? 0 : covered / total` por `cobertura,` (la variable local).

**3b) Reemplazar el cálculo del `cobertura` agregado del tenant** (líneas ~86-88). Hoy:

```typescript
const totalCost = bySub.reduce((a, b) => a + b.costMonth, 0);
const totalCovered = bySub.reduce((a, b) => a + b.cobertura * b.costMonth, 0);
const cobertura = totalCost === 0 ? 0 : totalCovered / totalCost;
```

Cambiar a:

```typescript
const totalCost = bySub.reduce((a, b) => a + b.costMonth, 0);
// Cobertura agregada = promedio simple de Cobertura-key(k) sobre keys requeridas con values usables,
// computada sobre TODO el costo del tenant (no sobre subs). Cada key cuenta igual.
const tenantCoberturaKeys = contract.keys.filter((k) => k.isRequired && hasUsableValues(k.values));
const tenantCoberturaRatios: number[] = [];
for (const k of tenantCoberturaKeys) {
  const presentTotal = rows.reduce(
    (a, r) => a + (Number(r[`cost_present_${sanitize(k.name)}`]) || 0),
    0,
  );
  tenantCoberturaRatios.push(totalCost === 0 ? 0 : presentTotal / totalCost);
}
const cobertura =
  tenantCoberturaRatios.length === 0
    ? null
    : tenantCoberturaRatios.reduce((a, b) => a + b, 0) / tenantCoberturaRatios.length;
```

**3c) Cambiar el tipo de `MetricsBySub.cobertura` y `TagQualityMetrics.cobertura` a `number | null`.** Hoy:

```typescript
export interface MetricsByKey {
  ...
}

export interface MetricsBySub {
  subId: string;
  subName: string;
  calidad: number | null;
  cobertura: number;    // ← cambiar a number | null
  costMonth: number;
}

export interface TagQualityMetrics {
  calidad: number | null;
  cobertura: number;    // ← cambiar a number | null
  bySub: MetricsBySub[];
  ...
}
```

Y al inicio de `aggregateMetrics`, el early return:

```typescript
if (!args.contract || args.contract.keys.length === 0) {
  return { calidad: null, cobertura: 0, bySub: [], byKey: [], warnings: [] };
}
```

Cambiar a:

```typescript
if (!args.contract || args.contract.keys.length === 0) {
  return { calidad: null, cobertura: null, bySub: [], byKey: [], warnings: [] };
}
```

- [ ] **Step 4: Correr tests para verificar que pasan**

```bash
pnpm --filter web test tag-quality-metrics
```

Expected: TODOS pasan.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/server/services/tag-quality-metrics.ts \
        apps/web/tests/unit/tag-quality-metrics.test.ts
git commit -m "refactor(tag-quality): cobertura = promedio simple sobre required keys (Plan 2.6)"
```

---

## Task 2: `getTagQualityMetrics` devuelve `defaultExplorerKey` (key de mayor costo) cuando no hay contrato

**Files:**

- Modify: `apps/web/src/server/services/tag-quality-metrics.ts` (extender shape)
- Modify: `apps/web/tests/unit/tag-quality-metrics.test.ts` (1 test nuevo)

- [ ] **Step 1: Escribir test que falla**

Agregar al `describe('getTagQualityMetrics ...', ...)` ya existente (o crear uno nuevo si hace falta) en `apps/web/tests/unit/tag-quality-metrics.test.ts`:

```typescript
it('returns defaultExplorerKey = key con más costo cuando no hay contrato', async () => {
  vi.resetModules();
  vi.doMock('../../src/server/services/tag-contract', () => ({
    getActiveContract: vi.fn().mockResolvedValue(null), // sin contrato firmado
  }));
  vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
    listSubAccounts: vi.fn().mockResolvedValue([]),
  }));
  vi.doMock('../../src/lib/fabric/queries/tags', () => ({
    getDetectedTagKeys: vi.fn().mockResolvedValue([
      { tag_key: 'Application_Service', total_cost: 50000, values_count: 5 },
      { tag_key: 'Environment', total_cost: 30000, values_count: 3 },
    ]),
  }));
  try {
    const mod = await import('../../src/server/services/tag-quality-metrics');
    const m = await mod.getTagQualityMetrics('ti724');
    expect(m.defaultExplorerKey).toBe('Application_Service');
    expect(m.cobertura).toBeNull(); // sin contrato
  } finally {
    vi.doUnmock('../../src/server/services/tag-contract');
    vi.doUnmock('../../src/lib/fabric/queries/dimensions');
    vi.doUnmock('../../src/lib/fabric/queries/tags');
  }
});

it('defaultExplorerKey = null cuando hay contrato firmado', async () => {
  vi.resetModules();
  vi.doMock('../../src/server/services/tag-contract', () => ({
    getActiveContract: vi.fn().mockResolvedValue({
      id: 'c1',
      tenantId: 'ti724',
      version: 1,
      signedAt: new Date(),
      signedBy: 'x',
      status: 'active',
      keys: [
        { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
      ],
      subOverrides: [],
    }),
  }));
  vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
    listSubAccounts: vi.fn().mockResolvedValue([]),
  }));
  vi.doMock('../../src/lib/fabric/queries/tag-coverage', () => ({
    runTagCoverage: vi.fn().mockResolvedValue([]),
    sanitize: (n: string) => n.replace(/[^A-Za-z0-9_]/g, '_'),
  }));
  try {
    const mod = await import('../../src/server/services/tag-quality-metrics');
    const m = await mod.getTagQualityMetrics('ti724');
    expect(m.defaultExplorerKey).toBeNull();
  } finally {
    vi.doUnmock('../../src/server/services/tag-contract');
    vi.doUnmock('../../src/lib/fabric/queries/dimensions');
    vi.doUnmock('../../src/lib/fabric/queries/tag-coverage');
  }
});
```

- [ ] **Step 2: Correr tests para verificar que fallan**

```bash
pnpm --filter web test tag-quality-metrics
```

Expected: 2 nuevos fallan (shape no incluye `defaultExplorerKey`).

- [ ] **Step 3: Extender shape y populate**

Editar `apps/web/src/server/services/tag-quality-metrics.ts`:

3a) Agregar al `TagQualityMetrics`:

```typescript
export interface TagQualityMetrics {
  calidad: number | null;
  cobertura: number | null;
  bySub: MetricsBySub[];
  byKey: MetricsByKey[];
  warnings: Array<{ key: string; reason: 'no-values' }>;
  /** Key sugerida para pre-seleccionar en el explorador cuando no hay contrato firmado.
   *  Es la key con mayor costo detectada en silver. Null si hay contrato o no hay tags. */
  defaultExplorerKey: string | null;
}
```

3b) En el early return (sin contrato):

```typescript
if (!args.contract || args.contract.keys.length === 0) {
  return {
    calidad: null,
    cobertura: null,
    bySub: [],
    byKey: [],
    warnings: [],
    defaultExplorerKey: null,
  };
}
```

3c) En el return final del happy-path agregar `defaultExplorerKey: null` (cuando hay contrato no aplica).

3d) En `getTagQualityMetrics`, manejar el branch sin contrato:

```typescript
import { getDetectedTagKeys } from '@/lib/fabric/queries/tags';

// ... dentro de getTagQualityMetrics:
if (!contract) {
  const detected = await getDetectedTagKeys({ limit: 1, lookbackDays: 90 });
  return {
    calidad: null,
    cobertura: null,
    bySub: [],
    byKey: [],
    warnings: [],
    defaultExplorerKey: detected[0]?.tag_key ?? null,
  };
}
// ... resto sigue igual, pero el aggregateMetrics result también necesita defaultExplorerKey: null
const aggregated = aggregateMetrics({ contract, subs, rows });
return { ...aggregated, defaultExplorerKey: null };
```

(Asegurarse de que `aggregateMetrics` ya retorna `defaultExplorerKey: null` en su shape, o spread aquí.)

- [ ] **Step 4: Correr tests**

```bash
pnpm --filter web test tag-quality-metrics
```

Expected: TODOS pasan.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/server/services/tag-quality-metrics.ts \
        apps/web/tests/unit/tag-quality-metrics.test.ts
git commit -m "feat(tag-quality): defaultExplorerKey for no-contract state (Plan 2.6)"
```

---

## Task 3: Pill Calidad → "Próximamente" + pill Cobertura maneja null

**Files:**

- Modify: `apps/web/src/components/tag-quality/quality-coverage-pills.tsx`
- Add tests if any existed for this component (probable que no haya — verificar con `find tests/unit -name "*pill*"`)

- [ ] **Step 1: Reescribir el componente**

Reemplazar el contenido de `apps/web/src/components/tag-quality/quality-coverage-pills.tsx` por:

```typescript
import { Card } from '@/components/ui/card';

interface Props {
  /** Preservado en el shape pero IGNORADO por la UI hasta Plan 2.7. */
  calidad?: number | null;
  cobertura: number | null;
  /** Cuando no hay contrato firmado, la pill Cobertura muestra "sin contrato" como nudge. */
  hasContract: boolean;
}

function fmtPct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function QualityCoveragePills({ cobertura, hasContract }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card className="ring-foreground/10 p-4 ring-1">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Calidad
        </div>
        <div className="mt-2 text-xl font-medium tabular-nums">
          <span
            className="text-muted-foreground italic"
            title="Disponible en próxima entrega"
          >
            Próximamente
          </span>
        </div>
        <div className="text-muted-foreground mt-1 text-xs">
          Dispersión ortográfica de keys — pendiente
        </div>
      </Card>
      <Card className="ring-foreground/10 p-4 ring-1">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Cobertura
        </div>
        <div className="mt-2 text-2xl font-semibold tabular-nums">
          {cobertura === null ? (
            <span
              className="text-muted-foreground italic text-base"
              title={
                hasContract
                  ? 'El contrato no tiene keys requeridas con values usables.'
                  : 'Firmá tu contrato para medir Cobertura.'
              }
            >
              —
            </span>
          ) : (
            fmtPct(cobertura)
          )}
        </div>
        <div className="text-muted-foreground mt-1 text-xs">
          {hasContract
            ? 'Promedio simple sobre keys requeridas'
            : 'Sin contrato firmado'}
        </div>
      </Card>
    </div>
  );
}
```

- [ ] **Step 2: Actualizar el consumer en `overview/page.tsx`**

Editar `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`. Pasar `hasContract` a la pill:

```tsx
const hasContract = (contract?.keys.length ?? 0) > 0;
// ...
<QualityCoveragePills
  calidad={metrics.calidad}
  cobertura={metrics.cobertura}
  hasContract={hasContract}
/>;
```

(`hasContract` ya está derivable del contract — agregarlo arriba si no está.)

- [ ] **Step 3: Verificar typecheck + tests**

```bash
pnpm --filter web typecheck
pnpm --filter web test
```

Expected: pasa.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/tag-quality/quality-coverage-pills.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/overview/page.tsx
git commit -m "feat(tag-quality): pill Calidad placeholder + pill Cobertura handles null (Plan 2.6)"
```

---

## Task 4: Explorador único en `/coverage` — eliminar matrix + compliance + tabs

**Files:**

- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` (eliminar branches matrix/compliance)
- Delete: `apps/web/src/components/tag-quality/coverage-tabs.tsx`
- Delete: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/matrix-view.tsx`
- Delete: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/compliance-view.tsx`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx` (recibe + render del agregado + banner sin-contrato + soporta `defaultKey`)

- [ ] **Step 1: Eliminar las vistas matrix y compliance**

```bash
rm apps/web/src/app/\(dashboard\)/tag-quality/coverage/_components/matrix-view.tsx
rm apps/web/src/app/\(dashboard\)/tag-quality/coverage/_components/compliance-view.tsx
rm apps/web/src/components/tag-quality/coverage-tabs.tsx
```

Si alguno tiene test asociado (`tests/unit/matrix-view*` etc.), eliminar también. Verificar con:

```bash
find apps/web/tests -name "*matrix*" -o -name "*compliance*" -o -name "*coverage-tabs*"
```

- [ ] **Step 2: Refactor `coverage/page.tsx`**

Reemplazar completamente el body de `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`:

```typescript
import { resolveTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { getActiveContract } from '@/server/services/tag-contract';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { ByTagView, type NonContractMetric } from './_components/by-tag-view';
import { firstOfMonth, dateLit } from '@/lib/util/sql-dates';
import { getSingleKeyCoverage } from '@/lib/fabric/queries/tag-coverage';
import Link from 'next/link';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickStr(v: string | string[] | undefined): string | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export default async function TagQualityCoveragePage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const tenantId = resolveTenantId();
  const subFilter = pickStr(sp.sub);

  const [metrics, contract] = await Promise.all([
    getTagQualityMetrics(tenantId, { subAccountId: subFilter ?? undefined }),
    getActiveContract(tenantId),
  ]);

  const contractKeyNames = contract?.keys.map((k) => k.name) ?? [];
  const hasContract = contractKeyNames.length > 0;
  const currency = filters.cur || 'USD';

  // Pre-selección sin contrato: defaultExplorerKey (key de mayor costo).
  // El usuario puede sobreescribir via ?key=.
  const urlKey = pickStr(sp.key);
  const selectedKey = urlKey ?? metrics.defaultExplorerKey ?? contractKeyNames[0] ?? null;

  // Cuando la key elegida no está en el contrato, se levanta cobertura on-demand
  // contra monthly_spend_by_tag (reusado de Plan 2.5).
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
        msg.includes('keyName con caracteres no soportados') ||
        msg.includes('monthStartISO debe ser YYYY-MM-DD');
      if (!isValidationError) throw e;
      nonContractMetric = null;
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Cobertura</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {hasContract
            ? 'Explorá la cobertura del contrato y drill-down por key.'
            : 'Explorá qué porcentaje del costo tiene cada key.'}
        </p>
      </header>

      {!hasContract && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900/40 dark:bg-amber-950/30">
          <p className="font-medium">Firmá tu contrato para métricas estratégicas.</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Por ahora mostramos cobertura por la key con más costo detectada en tus datos. Esto es
            un proxy exploratorio.{' '}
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

      <ByTagView
        byKey={metrics.byKey}
        contractKeyNames={contractKeyNames}
        selectedKey={selectedKey}
        currency={currency}
        nonContractMetric={nonContractMetric}
        coberturaContrato={metrics.cobertura}
        hasContract={hasContract}
      />
    </div>
  );
}
```

- [ ] **Step 3: Extender `ByTagView` para mostrar el agregado del contrato como pill grande arriba**

Editar `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`. Agregar props nuevas (`coberturaContrato: number | null`, `hasContract: boolean`) y un render top-level del pill agregado cuando hay contrato. El dropdown permite drill-down. Reemplazar el file completo por:

```typescript
import type { MetricsByKey } from '@/server/services/tag-quality-metrics';
import { CoverageKeyDropdown } from '@/components/tag-quality/coverage-key-dropdown';

export interface NonContractMetric {
  key: string;
  cobertura: number;
  costMonth: number;
}

interface Props {
  byKey: MetricsByKey[];
  contractKeyNames: string[];
  selectedKey: string | null;
  currency: string;
  nonContractMetric: NonContractMetric | null;
  coberturaContrato: number | null;
  hasContract: boolean;
}

function fmtPct(n: number | null): string {
  if (n === null) return '—';
  return `${Math.round(n * 100)}%`;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function ByTagView({
  byKey,
  contractKeyNames,
  selectedKey,
  currency,
  nonContractMetric,
  coberturaContrato,
  hasContract,
}: Props) {
  const contractFound = selectedKey ? byKey.find((k) => k.key === selectedKey) : null;
  const showNonContract = !!(selectedKey && !contractFound && nonContractMetric);

  return (
    <div className="space-y-4">
      {hasContract && (
        <div className="rounded-xl border bg-card p-6">
          <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Cobertura del contrato
          </div>
          <div className="mt-2 text-4xl font-semibold tabular-nums">
            {fmtPct(coberturaContrato)}
          </div>
          <div className="text-muted-foreground mt-2 text-xs">
            Promedio simple sobre las keys requeridas con values declarados.
          </div>
        </div>
      )}

      <div>
        <div className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
          Drill-down por tag
        </div>
        <CoverageKeyDropdown contractKeys={contractKeyNames} />
      </div>

      {!selectedKey && (
        <p className="text-muted-foreground text-sm">
          Elegí una key del dropdown para ver detalle.
        </p>
      )}
      {contractFound && <ContractCard m={contractFound} currency={currency} />}
      {showNonContract && nonContractMetric && (
        <NonContractCard m={nonContractMetric} currency={currency} hasContract={hasContract} />
      )}
    </div>
  );
}

function ContractCard({ m, currency }: { m: MetricsByKey; currency: string }) {
  return (
    <div className="rounded-xl border p-4">
      <h3 className="font-mono text-base">{m.key}</h3>
      <div className="text-muted-foreground mt-1 text-xs">
        {m.isRequired ? 'Requerida en contrato' : 'Opcional en contrato'} ·{' '}
        {fmtCurrency(m.costMonth, currency)} este mes con value no vacío
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura-key</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(m.cobertura)}</dd>
        </div>
      </dl>
    </div>
  );
}

function NonContractCard({
  m,
  currency,
  hasContract,
}: {
  m: NonContractMetric;
  currency: string;
  hasContract: boolean;
}) {
  return (
    <div className="rounded-xl border p-4">
      <h3 className="font-mono text-base">{m.key}</h3>
      <div className="text-muted-foreground mt-1 text-xs">
        {hasContract ? 'No canónica · ' : ''}
        {fmtCurrency(m.costMonth, currency)} este mes con value no vacío
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura-key</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(m.cobertura)}</dd>
        </div>
      </dl>
    </div>
  );
}
```

(Nota: la pill por-key ya NO muestra Calidad como columna; eso se difiere a Plan 2.7. Si Plan 2.5 dejó esa columna visible, sale en este refactor.)

- [ ] **Step 4: Verificar typecheck + tests**

```bash
pnpm --filter web typecheck
pnpm --filter web test
```

Expected: pasa. Buscar referencias dangling a `CoverageTabs`, `MatrixView`, `ComplianceView`:

```bash
grep -rn "CoverageTabs\|MatrixView\|ComplianceView" apps/web/src 2>/dev/null
```

Expected: 0 resultados. Si quedan, limpiar.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/coverage/page.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/coverage/_components/by-tag-view.tsx
git add -u apps/web/src/app/\(dashboard\)/tag-quality/coverage/_components/ \
        apps/web/src/components/tag-quality/coverage-tabs.tsx 2>/dev/null || true
git commit -m "feat(tag-quality): explorador único en /coverage (Plan 2.6)"
```

(Confirmar que `git status` muestra los archivos eliminados como `deleted` en el commit.)

---

## Task 5: Verificación final + Next.js build

**Files:**

- N/A (verification)

- [ ] **Step 1: Run full test suite**

```bash
pnpm --filter web test
```

Expected: pasan TODOS. Si bajó el total respecto al baseline de Task 0, es esperado (tests eliminados de matrix/compliance views). Si subió, mejor — los 6 nuevos del Plan 2.6.

- [ ] **Step 2: Run typecheck**

```bash
pnpm --filter web typecheck
```

Expected: 0 errores.

- [ ] **Step 3: Run Next.js build (boundary check)**

Check crítico que vitest+typecheck no atrapan — memoria `feedback_next16_build_check`:

```bash
pnpm --filter web build
```

Expected: build OK.

- [ ] **Step 4: Smoke local end-to-end**

Con `USE_FAKE_DATA=true pnpm dev`:

1. `/tag-quality/overview`:
   - Pill Calidad muestra "Próximamente" en italic + tooltip
   - Pill Cobertura muestra `%` (promedio simple) con caption "Promedio simple sobre keys requeridas"
2. `/tag-quality/coverage` (con contrato firmado simulado):
   - Pill grande arriba "Cobertura del contrato XX%"
   - Dropdown abajo permite seleccionar key (con/sin canónica)
   - Drill-down card muestra solo Cobertura-key (sin columna Calidad)
   - **NO** aparecen pestañas "Por tag / Matriz / Compliance"
3. `/tag-quality/coverage` (simulando sin contrato — borrar contrato local o `USE_FAKE_DATA` apunte a estado sin contrato):
   - Banner ámbar "Firmá tu contrato para métricas estratégicas" + link
   - Sin pill grande arriba; el dropdown viene pre-seleccionado con la key de mayor costo
   - Drill-down funciona
4. Filtro sub:
   - `?sub=<id>` recalcula la Cobertura del contrato (promedio sobre el scope de la sub)
   - `?sub=<id>` recalcula la Cobertura-key del drill-down

- [ ] **Step 5: (Opcional) Smoke contra prod si MFA disponible**

Si `az login` está vigente:

```bash
unset USE_FAKE_DATA
pnpm --filter web dev
```

Validar visualmente que la Cobertura del contrato cambia respecto del valor pre-Plan-2.6 (cliente TI724 con contrato Owner). El número va a ser distinto al actual — esto es esperable y se anota en STATE.md post-merge.

- [ ] **Step 6: Pushear branch + abrir PR**

```bash
git push -u origin <worktree-branch-name>
gh pr create --title "Tag Quality Plan 2.6 — Cobertura re-modelada (promedio simple + explorador)" \
  --body "$(cat <<'EOF'
## Summary

Plan 2.6 re-modela **solo Cobertura** según el modelo cerrado con el cliente (Calidad queda para Plan 2.7).

- **Fórmula nueva**: Cobertura del contrato = promedio simple de Cobertura-key sobre keys requeridas con values usables. Antes: AND estricto (`cost_covered/cost_total`).
- **Por sub**: mismo cálculo, distinto scope (incluye sub-overrides aflojados).
- **UI explorador único**: se eliminan los sub-views `matrix` y `compliance` de `/coverage`. Pestañas (`CoverageTabs`) borradas. Una pill grande arriba con la Cobertura del contrato + dropdown para drill-down por key.
- **Estado sin contrato**: banner ámbar + pre-selección automática de la key con más costo (proxy exploratorio) vía `defaultExplorerKey`.
- **Pill Calidad → placeholder "Próximamente"** en `/overview` mientras Plan 2.7 no esté live. El cómputo subyacente no se borra (preservado en el shape para compat).

Brief: `docs/superpowers/plans/2026-05-31-tag-quality-plan-2-6-cobertura-brief.md`
Plan: `docs/superpowers/plans/2026-05-31-tag-quality-plan-2-6.md`
Spec maestro actualizado en sección **Métricas y scores → Cobertura** y **Pestañas UI → 2. Cobertura**.

## Test plan

- [x] Tests vitest: +6 nuevos (4 del aggregate refactor + 2 del defaultExplorerKey), todos pasan
- [x] Typecheck OK
- [x] `pnpm --filter web build` OK
- [ ] Smoke local: 4 escenarios listados en plan Task 5 step 4
- [ ] Smoke prod (si MFA disponible): validar que el número de Cobertura del contrato cambia respecto del baseline

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

---

## Self-Review Checklist (autor del plan)

1. **Scope discipline**: SOLO Cobertura. Calidad queda placeholder; Plan 2.7 la re-modela. NO se toca lógica de Calidad (`byKey.calidad`, `metrics.calidad`, `bySub.calidad`) — solo se oculta de la UI.
2. **Type consistency**:
   - `MetricsBySub.cobertura: number | null` y `TagQualityMetrics.cobertura: number | null` (cambio breaking — consumers son `QualityCoveragePills` y `ByTagView`, ambos actualizados).
   - `TagQualityMetrics.defaultExplorerKey: string | null` agregado.
   - `ByTagView` recibe `coberturaContrato: number | null` y `hasContract: boolean`.
3. **Tests cubren las decisiones cerradas del brief**:
   - 1 key 80% → 80% (Task 1 test 1)
   - 2 keys 90/50 → 70% (variante 80/20 en Task 1 test 2)
   - 0 keys requeridas → null (Task 1 test 3)
   - Required sin values queda fuera del promedio (Task 1 test 4)
   - Filtro sub propaga (cubierto por Plan 2.5; este plan no introduce regresión)
   - `defaultExplorerKey` (Task 2)
4. **Archivos eliminados**: `matrix-view.tsx`, `compliance-view.tsx`, `coverage-tabs.tsx`. Grep final asegura 0 refs dangling.
5. **Compatibilidad SQL**: `cost_covered` ya no se usa pero queda en el SQL — borrarlo es deuda Plan 2.8 (Cobertura-value).
6. **Memorias respetadas**:
   - `feedback_worktree_baseref_local_commits_lost` → push main antes de worktree (Task 0)
   - `feedback_next16_build_check` → `pnpm build` (Task 5 step 3)
   - `feedback_no_stdout_leak_for_creds` → este plan no toca credenciales
   - `project_tag_quality_live_state` → se actualiza post-merge (no en este plan, en sesión wrap-up)
