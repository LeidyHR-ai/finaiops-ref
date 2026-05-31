# Tag Quality Plan 2.5 — Hotfix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolver 3 bugs reales de Plan 2 (Calidad falsa, by-tag de keys no canónicas, filtro sub que no filtra) + plus barato de Consistencia con dropdown dinámico.

**Architecture:**

- Fix A: `aggregateMetrics` excluye del cómputo de Calidad las keys required cuyo `hasUsableValues` es false. Propaga `null` correctamente sub-level, tenant-level, y byKey-level. Matrix view ya maneja `null` con "n/a" italic.
- Fix B: Nueva `getSingleKeyCoverage` contra `monthly_spend_by_tag`. La página `/coverage?view=by-tag` brancha: contractual → usa `metrics.byKey`; detectada → llama la nueva query. `ByTagView` recibe `isCanonical: boolean`.
- Fix C: Dropdown Subscription se mueve al `tag-quality/layout.tsx` (nuevo `SubFilterBar` client component + nuqs `?sub=`). `runTagCoverage` y `getTagQualityMetrics` aceptan `subAccountId?` opcional → filtran al SQL via `AND s.SubAccountId = '...'`. Tanto `/overview` como `/coverage` leen `sp.sub` y propagan.
- Fix D: `TagQualityControls` fetchea `/api/tag-contract/detected-tags` (mismo patrón que `CoverageKeyDropdown`) con fallback hardcoded.

**Tech Stack:** Next.js 16 (RSC), Vitest, nuqs, Fabric T-SQL via `fabricQuery`, Tailwind, shadcn/ui.

---

## Task 0: Setup worktree y baseline

**Files:**

- N/A (workspace setup)

- [ ] **Step 1: Verificar main pusheado**

Run desde `/Users/juanperez/FinAiOps`:

```bash
git status -sb
git log origin/main..HEAD --oneline
```

Expected: `## main...origin/main` (vacío) y log vacío. Si hay commits locales no pusheados, hacer `git push origin main` antes de continuar.

- [ ] **Step 2: Crear worktree aislado**

Invocar la skill `superpowers:using-git-worktrees` (el harness ofrece EnterWorktree). Nombre sugerido: `tag-quality-plan-2-5-hotfix`. Base: `main`.

- [ ] **Step 3: Baseline tests dentro del worktree**

```bash
pnpm --filter web test
```

Expected: 207+ tests passing (estado post Plan 2 LIVE). Anotar el número exacto en una nota mental.

---

## Task 1: Fix A — Excluir keys required-no-values del cómputo de Calidad

**Files:**

- Modify: `apps/web/src/server/services/tag-quality-metrics.ts:64-74` (sub-level loop) y `:94-136` (byKey)
- Modify: `apps/web/tests/unit/tag-quality-metrics.test.ts:83-109` (test viejo "calidad=1" → ahora null)
- Add to: `apps/web/tests/unit/tag-quality-metrics.test.ts` (3 tests nuevos)

- [ ] **Step 1: Escribir tests que fallan**

Editar `apps/web/tests/unit/tag-quality-metrics.test.ts`:

1. **Modificar** el test existente (líneas ~83-109) "emits warning for key with no usable values (decision 8)". Cambiar la última aserción `expect(m.calidad).toBe(1)` por `expect(m.calidad).toBeNull()` y agregar `expect(m.byKey.find(k => k.key === 'Owner')?.calidad).toBeNull()`. Renombrar el test a `'returns null calidad when all required keys lack usable values'`.

2. **Agregar** estos tests nuevos en el bloque `describe('aggregateMetrics', ...)`:

```typescript
it('skips required-no-values keys from per-sub calidad ratios', () => {
  const contract: Contract = {
    ...baseContract,
    keys: [
      // Owner: required, NO values usables (igual al caso real del cliente)
      { name: 'Owner', isRequired: true, values: [{ name: '', isOpenSet: false }] },
      // Environment: required, CON values usables
      { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
    ],
  };
  const m = aggregateMetrics({
    contract,
    subs,
    rows: [
      {
        SubAccountId: 'sub-a',
        // Owner present con value vacío → SQL fallback canonical=present
        cost_present_Owner: 100,
        cost_canonical_Owner: 100,
        // Environment present, 80% canonical
        cost_present_Environment: 100,
        cost_canonical_Environment: 80,
        cost_covered: 100,
        cost_total: 100,
      },
    ],
  });
  // Calidad del sub debe ser SOLO el ratio de Environment (0.8), NO promedio con Owner (1.0).
  expect(m.bySub[0]!.calidad).toBeCloseTo(0.8, 4);
  expect(m.calidad).toBeCloseTo(0.8, 4);
});

it('byKey[k].calidad is null for required-no-values key', () => {
  const contract: Contract = {
    ...baseContract,
    keys: [
      { name: 'Owner', isRequired: true, values: [{ name: '', isOpenSet: false }] },
      { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
    ],
  };
  const m = aggregateMetrics({
    contract,
    subs,
    rows: [
      {
        SubAccountId: 'sub-a',
        cost_present_Owner: 100,
        cost_canonical_Owner: 100,
        cost_present_Environment: 100,
        cost_canonical_Environment: 80,
        cost_covered: 100,
        cost_total: 100,
      },
    ],
  });
  expect(m.byKey.find((k) => k.key === 'Owner')?.calidad).toBeNull();
  expect(m.byKey.find((k) => k.key === 'Environment')?.calidad).toBeCloseTo(0.8, 4);
});
```

- [ ] **Step 2: Correr tests para verificar que fallan**

Run desde el worktree:

```bash
pnpm --filter web test tag-quality-metrics
```

Expected: 3 tests fallan (el viejo modificado + los 2 nuevos). Los demás pasan.

- [ ] **Step 3: Implementar el fix en `aggregateMetrics`**

Editar `apps/web/src/server/services/tag-quality-metrics.ts`:

3a) En el loop `bySub` (líneas 60-83), reemplazar el cómputo de `ratios`. Reemplazar:

```typescript
// All required keys contribute to calidad uniformly. For keys with no usable values,
// the SQL canonical check falls back to presence-only (decision 8), so canonical=present
// and ratio=1.0 — which correctly reflects that every present tag is canonical.
const requiredKeys = contract.keys.filter((k) => k.isRequired);
const ratios: number[] = [];
for (const k of requiredKeys) {
  const present = Number(r[`cost_present_${sanitize(k.name)}`]) || 0;
  const canonical = Number(r[`cost_canonical_${sanitize(k.name)}`]) || 0;
  if (present > 0) ratios.push(canonical / present);
}
const calidad = ratios.length === 0 ? null : ratios.reduce((a, b) => a + b, 0) / ratios.length;
```

por:

```typescript
// Solo keys required CON values usables contribuyen a Calidad.
// Keys required-sin-values quedan fuera del promedio: el SQL hace fallback a
// canonical=presence (ratio=1.0 trivial) que inflaría el promedio. La cobertura
// del banner ⚠ ya alerta al usuario que esa key necesita ser reabierta.
const calidadKeys = contract.keys.filter((k) => k.isRequired && hasUsableValues(k.values));
const ratios: number[] = [];
for (const k of calidadKeys) {
  const present = Number(r[`cost_present_${sanitize(k.name)}`]) || 0;
  const canonical = Number(r[`cost_canonical_${sanitize(k.name)}`]) || 0;
  if (present > 0) ratios.push(canonical / present);
}
const calidad = ratios.length === 0 ? null : ratios.reduce((a, b) => a + b, 0) / ratios.length;
```

3b) En el `byKey.map` (líneas 94-136), reemplazar el cálculo de `calidad`:

```typescript
      calidad: presentTotal === 0 ? null : canonicalTotal / presentTotal,
```

por:

```typescript
      calidad:
        k.isRequired && !hasValues
          ? null
          : presentTotal === 0
            ? null
            : canonicalTotal / presentTotal,
```

- [ ] **Step 4: Correr tests para verificar que pasan**

```bash
pnpm --filter web test tag-quality-metrics
```

Expected: TODOS los tests del file pasan (los 3 nuevos + los modificados + los originales sin cambios).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/server/services/tag-quality-metrics.ts \
        apps/web/tests/unit/tag-quality-metrics.test.ts
git commit -m "fix(tag-quality): exclude required-no-values keys from Calidad (Plan 2.5 Fix A)"
```

---

## Task 2: Fix C SQL — `runTagCoverage` acepta `subAccountId` opcional

**Files:**

- Modify: `apps/web/src/lib/fabric/queries/tag-coverage.ts` (BuildArgs, buildTagCoverageQuery)
- Modify: `apps/web/tests/unit/tag-coverage-query.test.ts` (1 test nuevo)

- [ ] **Step 1: Escribir el test que falla**

Agregar al `describe('buildTagCoverageQuery', ...)` en `apps/web/tests/unit/tag-coverage-query.test.ts`:

```typescript
it('filters by subAccountId when provided', () => {
  const sql = buildTagCoverageQuery({
    contractKeys,
    canonicalValues,
    subOverrides: [],
    monthStartISO: '2026-05-01',
    monthEndISO: '2026-06-01',
    subAccountId: 'sub-pruebas',
  });
  expect(sql).toContain("s.SubAccountId = 'sub-pruebas'");
});

it('escapes single quote in subAccountId', () => {
  const sql = buildTagCoverageQuery({
    contractKeys,
    canonicalValues,
    subOverrides: [],
    monthStartISO: '2026-05-01',
    monthEndISO: '2026-06-01',
    subAccountId: "sub-O'Brien",
  });
  expect(sql).toContain("s.SubAccountId = 'sub-O''Brien'");
});

it('omits sub filter when subAccountId is undefined', () => {
  const sql = buildTagCoverageQuery({
    contractKeys,
    canonicalValues,
    subOverrides: [],
    monthStartISO: '2026-05-01',
    monthEndISO: '2026-06-01',
  });
  expect(sql).not.toContain('s.SubAccountId =');
});
```

- [ ] **Step 2: Correr test para verificar que falla**

```bash
pnpm --filter web test tag-coverage-query
```

Expected: los 3 nuevos fallan (uno o más).

- [ ] **Step 3: Agregar `subAccountId` a BuildArgs y al WHERE del CTE**

Editar `apps/web/src/lib/fabric/queries/tag-coverage.ts`:

3a) Agregar `subAccountId?: string` a `BuildArgs`:

```typescript
export interface BuildArgs {
  contractKeys: ContractKeySpec[];
  canonicalValues: CanonicalValueSpec[];
  subOverrides: SubOverrideSpec[];
  monthStartISO: string;
  monthEndISO: string;
  subAccountId?: string;
}
```

3b) En `buildTagCoverageQuery`, justo antes del `return`, agregar el filtro al WHERE del CTE. Reemplazar:

```typescript
  return `
WITH recursos AS (
  SELECT
    s.SubAccountId,
    s.ServiceCategory,
    s.BilledCost,
    s.Tags_json
  FROM silver_focus_cost s
  WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'
)
```

por:

```typescript
  const subFilter = args.subAccountId
    ? ` AND s.SubAccountId = '${escapeSqlString(args.subAccountId)}'`
    : '';

  return `
WITH recursos AS (
  SELECT
    s.SubAccountId,
    s.ServiceCategory,
    s.BilledCost,
    s.Tags_json
  FROM silver_focus_cost s
  WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'${subFilter}
)
```

- [ ] **Step 4: Correr tests**

```bash
pnpm --filter web test tag-coverage-query
```

Expected: los 3 nuevos pasan + los originales pasan sin cambios.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/fabric/queries/tag-coverage.ts \
        apps/web/tests/unit/tag-coverage-query.test.ts
git commit -m "feat(tag-coverage): optional subAccountId filter in runTagCoverage (Plan 2.5 Fix C step 1)"
```

---

## Task 3: Fix C servicio — `getTagQualityMetrics` propaga `subAccountId`

**Files:**

- Modify: `apps/web/src/server/services/tag-quality-metrics.ts` (firma de `getTagQualityMetrics`)
- Modify: `apps/web/tests/unit/tag-quality-metrics.test.ts` (1 test nuevo)

- [ ] **Step 1: Escribir el test que falla**

Agregar al final del file (después del último describe):

```typescript
describe('getTagQualityMetrics — sub filter', () => {
  it('propagates subAccountId to runTagCoverage when provided', async () => {
    vi.resetModules();
    const runTagCoverageMock = vi.fn().mockResolvedValue([]);
    vi.doMock('../../src/server/services/tag-contract', () => ({
      getActiveContract: vi.fn().mockResolvedValue({
        id: 'c1',
        tenantId: 'ti724',
        version: 1,
        signedAt: new Date(),
        signedBy: 'x',
        status: 'active',
        keys: [{ name: 'Owner', isRequired: true, values: [{ name: 'x', isOpenSet: false }] }],
        subOverrides: [],
      }),
    }));
    vi.doMock('../../src/lib/fabric/queries/tag-coverage', () => ({
      runTagCoverage: runTagCoverageMock,
      sanitize: (n: string) => n.replace(/[^A-Za-z0-9_]/g, '_'),
    }));
    vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
      listSubAccounts: vi.fn().mockResolvedValue([]),
    }));
    try {
      const mod = await import('../../src/server/services/tag-quality-metrics');
      await mod.getTagQualityMetrics('ti724', { subAccountId: 'sub-foo' });
      expect(runTagCoverageMock).toHaveBeenCalledWith(
        expect.objectContaining({ subAccountId: 'sub-foo' }),
      );
    } finally {
      vi.doUnmock('../../src/server/services/tag-contract');
      vi.doUnmock('../../src/lib/fabric/queries/tag-coverage');
      vi.doUnmock('../../src/lib/fabric/queries/dimensions');
    }
  });
});
```

- [ ] **Step 2: Correr test para verificar que falla**

```bash
pnpm --filter web test tag-quality-metrics
```

Expected: el nuevo test falla (`getTagQualityMetrics` no acepta opts).

- [ ] **Step 3: Implementar la nueva firma**

Editar `apps/web/src/server/services/tag-quality-metrics.ts`. Reemplazar:

```typescript
export async function getTagQualityMetrics(tenantId: string): Promise<TagQualityMetrics> {
  const [contract, rawSubs] = await Promise.all([getActiveContract(tenantId), listSubAccounts()]);
```

por:

```typescript
export interface GetTagQualityMetricsOpts {
  subAccountId?: string;
}

export async function getTagQualityMetrics(
  tenantId: string,
  opts?: GetTagQualityMetricsOpts,
): Promise<TagQualityMetrics> {
  const [contract, rawSubs] = await Promise.all([getActiveContract(tenantId), listSubAccounts()]);
```

Y dentro de la función, en la llamada a `runTagCoverage(...)`, agregar `subAccountId: opts?.subAccountId` al objeto de args.

- [ ] **Step 4: Correr tests**

```bash
pnpm --filter web test tag-quality-metrics
```

Expected: TODOS pasan.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/server/services/tag-quality-metrics.ts \
        apps/web/tests/unit/tag-quality-metrics.test.ts
git commit -m "feat(tag-quality): getTagQualityMetrics accepts subAccountId opt (Plan 2.5 Fix C step 2)"
```

---

## Task 4: Fix C UI — Mover dropdown Subscription al layout

**Files:**

- Create: `apps/web/src/components/tag-quality/sub-filter-bar.tsx`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/layout.tsx`
- Modify: `apps/web/src/components/tag-quality/coverage-tabs.tsx`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`

- [ ] **Step 1: Leer el layout actual**

Run:

```bash
cat apps/web/src/app/\(dashboard\)/tag-quality/layout.tsx
```

Necesario para saber cómo está estructurado (probable: render tabs + `{children}`).

- [ ] **Step 2: Crear `SubFilterBar`**

Crear `apps/web/src/components/tag-quality/sub-filter-bar.tsx`:

```typescript
'use client';

import { useQueryStates, parseAsString } from 'nuqs';

interface Sub {
  subAccountId: string;
  subAccountName: string;
}

interface Props {
  subs: Sub[];
}

export function SubFilterBar({ subs }: Props) {
  const [{ sub }, setState] = useQueryStates(
    { sub: parseAsString.withDefault('') },
    { shallow: false },
  );
  return (
    <div className="flex flex-col">
      <label htmlFor="sub-filter-global" className="text-muted-foreground text-xs">
        Subscription
      </label>
      <select
        id="sub-filter-global"
        value={sub}
        onChange={(e) => setState({ sub: e.target.value })}
        className="h-8 rounded-lg border px-2 text-sm"
      >
        <option value="">Todas</option>
        {subs.map((s) => (
          <option key={s.subAccountId} value={s.subAccountId}>
            {s.subAccountName}
          </option>
        ))}
      </select>
    </div>
  );
}
```

- [ ] **Step 3: Insertar `SubFilterBar` en el layout**

Editar `apps/web/src/app/(dashboard)/tag-quality/layout.tsx`. En el JSX, justo después del header/título o arriba de las tabs (depende de estructura actual; ver Step 1), agregar:

```tsx
const rawSubs = await listSubAccounts();
const subs = rawSubs.map((r) => ({
  subAccountId: r.sub_account_id,
  subAccountName: r.sub_account_name,
}));
```

(arriba en la función async del layout) y en el JSX:

```tsx
<div className="flex justify-end">
  <SubFilterBar subs={subs} />
</div>
```

Importar al inicio del file:

```typescript
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { SubFilterBar } from '@/components/tag-quality/sub-filter-bar';
```

- [ ] **Step 4: Quitar dropdown de `CoverageTabs`**

Editar `apps/web/src/components/tag-quality/coverage-tabs.tsx`:

4a) Quitar la prop `subs` y el `subs: Sub[]` de la interface `Props`. La interface queda solo `hasContract` y `hasContractValues`.

4b) Quitar `sub: parseAsString.withDefault('')` del `useQueryStates` (queda solo `view`).

4c) Quitar todo el `<div className="flex flex-col">...</div>` del Subscription dropdown (líneas ~71-88). El return queda solo con el `role="tablist"` div y se simplifica el wrapper exterior si ya no necesita ser flex con justify-between.

4d) Quitar el import `Sub` si era local.

- [ ] **Step 5: Quitar prop `subs` del consumer en `coverage/page.tsx`**

Editar `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`:

5a) Quitar la llamada redundante a `listSubAccounts()` y el mapeo a `subs` (ahora vive en layout). Reemplazar el `Promise.all` original por solo `[metrics, contract]`.

5b) En el JSX, cambiar `<CoverageTabs subs={subs} hasContract={hasContract} hasContractValues={hasContractValues} />` por `<CoverageTabs hasContract={hasContract} hasContractValues={hasContractValues} />`.

- [ ] **Step 6: Leer `sp.sub` en `overview/page.tsx` y `coverage/page.tsx`**

6a) En `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`:

Agregar después de `const sp = await searchParams;`:

```typescript
const subFilter = pickStr(sp.sub);
```

Donde `pickStr` se define al inicio del file (copiar de `coverage/page.tsx`):

```typescript
function pickStr(v: string | string[] | undefined): string | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}
```

Y cambiar la llamada a `getTagQualityMetrics(tenantId)` por `getTagQualityMetrics(tenantId, { subAccountId: subFilter ?? undefined })`.

6b) En `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`:

Agregar después del `const view = ...`:

```typescript
const subFilter = pickStr(sp.sub);
```

Y cambiar `getTagQualityMetrics(tenantId)` por `getTagQualityMetrics(tenantId, { subAccountId: subFilter ?? undefined })`.

- [ ] **Step 7: Verificar build + tests**

```bash
pnpm --filter web typecheck
pnpm --filter web test
```

Expected: typecheck pasa (sin la prop `subs` en CoverageTabs), todos los tests pasan.

- [ ] **Step 8: Smoke local del filtro sub**

Run desde `apps/web`:

```bash
USE_FAKE_DATA=true pnpm dev
```

Abrir `http://localhost:3000/tag-quality/overview` y `http://localhost:3000/tag-quality/coverage`. Verificar:

- Dropdown Subscription aparece arriba (layout-level), visible en ambas tabs
- Cambiar a una sub específica → URL cambia a `?sub=<id>`, métricas se actualizan
- `Todas` resetea

- [ ] **Step 9: Commit**

```bash
git add apps/web/src/components/tag-quality/sub-filter-bar.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/layout.tsx \
        apps/web/src/components/tag-quality/coverage-tabs.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/overview/page.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/coverage/page.tsx
git commit -m "feat(tag-quality): sub filter at layout level + reads ?sub on overview/coverage (Plan 2.5 Fix C)"
```

---

## Task 5: Fix B SQL — `getSingleKeyCoverage` contra `monthly_spend_by_tag`

**Files:**

- Modify: `apps/web/src/lib/fabric/queries/tag-coverage.ts` (nueva función exportada)
- Modify: `apps/web/tests/unit/tag-coverage-query.test.ts` (2 tests nuevos)

- [ ] **Step 1: Escribir tests que fallan**

Agregar al final de `apps/web/tests/unit/tag-coverage-query.test.ts`:

```typescript
describe('buildSingleKeyCoverageQuery', () => {
  it('produces SQL with tag_key filter + sub filter + month range', async () => {
    const { buildSingleKeyCoverageQuery } =
      await import('../../src/lib/fabric/queries/tag-coverage');
    const sql = buildSingleKeyCoverageQuery({
      keyName: 'Department',
      monthStartISO: '2026-05-01',
      subAccountId: 'sub-x',
    });
    // tag_key filter: IN (keyName, '_untagged_') para separar presente/untagged
    expect(sql).toContain("tag_key IN ('Department', '_untagged_')");
    expect(sql).toContain("billing_month = '2026-05-01'");
    expect(sql).toContain("sub_account_id = 'sub-x'");
  });

  it('omits sub filter when subAccountId not provided', async () => {
    const { buildSingleKeyCoverageQuery } =
      await import('../../src/lib/fabric/queries/tag-coverage');
    const sql = buildSingleKeyCoverageQuery({
      keyName: 'Department',
      monthStartISO: '2026-05-01',
    });
    expect(sql).not.toContain('sub_account_id =');
  });

  it('escapes single quote in keyName', async () => {
    const { buildSingleKeyCoverageQuery } =
      await import('../../src/lib/fabric/queries/tag-coverage');
    // keyName con caracteres unsafe → debería tirar (mismos guards que el resto)
    expect(() =>
      buildSingleKeyCoverageQuery({
        keyName: "Dept'; DROP",
        monthStartISO: '2026-05-01',
      }),
    ).toThrow();
  });
});
```

- [ ] **Step 2: Correr tests para verificar que fallan**

```bash
pnpm --filter web test tag-coverage-query
```

Expected: 3 nuevos fallan (función no existe).

- [ ] **Step 3: Implementar `buildSingleKeyCoverageQuery` + `getSingleKeyCoverage`**

Editar `apps/web/src/lib/fabric/queries/tag-coverage.ts`. Al final del file (después de `runTagCoverage`), agregar:

```typescript
export interface SingleKeyCoverageArgs {
  keyName: string;
  monthStartISO: string; // 'YYYY-MM-DD' — first of target month
  subAccountId?: string;
}

export interface SingleKeyCoverageRow {
  cobertura: number; // 0..1
  costMonth: number; // $ con esa key presente y value no vacío
}

const TAG_KEY_SAFE_RE = /^[A-Za-z0-9_\-]+$/;

export function buildSingleKeyCoverageQuery(args: SingleKeyCoverageArgs): string {
  if (!ISO_DATE_RE.test(args.monthStartISO)) {
    throw new Error(`monthStartISO debe ser YYYY-MM-DD, recibido: ${args.monthStartISO}`);
  }
  if (!TAG_KEY_SAFE_RE.test(args.keyName)) {
    throw new Error(`keyName con caracteres no soportados: ${args.keyName}`);
  }
  const subFilter = args.subAccountId
    ? ` AND sub_account_id = '${escapeSqlString(args.subAccountId)}'`
    : '';
  // tag_key IN (X, '_untagged_'): denominador = total mes (X + untagged).
  // present = costo con tag_key=X AND tag_value!='' (filas con esa key y un value real).
  return `
SELECT
  SUM(CASE WHEN tag_key = '${escapeSqlString(args.keyName)}' AND tag_value <> '' THEN billed_cost ELSE 0 END) AS cost_present,
  SUM(billed_cost) AS cost_total
FROM monthly_spend_by_tag
WHERE tag_key IN ('${escapeSqlString(args.keyName)}', '_untagged_')
  AND billing_month = '${args.monthStartISO}'${subFilter}
`.trim();
}

export async function getSingleKeyCoverage(
  args: SingleKeyCoverageArgs,
): Promise<SingleKeyCoverageRow> {
  const sql = buildSingleKeyCoverageQuery(args);
  const rows = await fabricQuery<{ cost_present: number; cost_total: number }>(sql);
  const r = rows[0];
  const present = Number(r?.cost_present) || 0;
  const total = Number(r?.cost_total) || 0;
  return {
    cobertura: total === 0 ? 0 : present / total,
    costMonth: present,
  };
}
```

- [ ] **Step 4: Correr tests**

```bash
pnpm --filter web test tag-coverage-query
```

Expected: todos pasan.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/fabric/queries/tag-coverage.ts \
        apps/web/tests/unit/tag-coverage-query.test.ts
git commit -m "feat(tag-coverage): getSingleKeyCoverage for non-canonical keys (Plan 2.5 Fix B step 1)"
```

---

## Task 6: Fix B UI — Branching en `coverage/page.tsx` + `ByTagView` con `isCanonical`

**Files:**

- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`

- [ ] **Step 1: Adaptar `ByTagView` para aceptar branche non-canonical**

Editar `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`. Reemplazar el file completo por:

```typescript
import type { MetricsByKey } from '@/server/services/tag-quality-metrics';
import { CoverageKeyDropdown } from '@/components/tag-quality/coverage-key-dropdown';

interface ContractMetric {
  key: string;
  isRequired: boolean;
  hasValues: boolean;
  calidad: number | null;
  cobertura: number;
  costMonth: number;
}

interface NonContractMetric {
  key: string;
  cobertura: number;
  costMonth: number;
}

interface Props {
  byKey: MetricsByKey[];
  contractKeyNames: string[];
  selectedKey: string | null;
  currency: string;
  // Cuando selectedKey NO está en contractKeyNames y se eligió igual en el dropdown,
  // la página pasa esta data alternativa con cobertura+$ (sin calidad).
  nonContractMetric: NonContractMetric | null;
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
}: Props) {
  const contractFound = selectedKey ? byKey.find((k) => k.key === selectedKey) : null;
  const showNonContract = !!(selectedKey && !contractFound && nonContractMetric);

  return (
    <div className="space-y-4">
      <CoverageKeyDropdown contractKeys={contractKeyNames} />
      {!selectedKey && (
        <p className="text-muted-foreground text-sm">
          Elegí una key del dropdown para ver detalle.
        </p>
      )}
      {contractFound && (
        <ContractCard m={contractFound} currency={currency} />
      )}
      {showNonContract && nonContractMetric && (
        <NonContractCard m={nonContractMetric} currency={currency} />
      )}
    </div>
  );
}

function ContractCard({ m, currency }: { m: ContractMetric; currency: string }) {
  return (
    <div className="rounded-xl border p-4">
      <h3 className="font-mono text-base">{m.key}</h3>
      <div className="text-muted-foreground mt-1 text-xs">
        {m.isRequired ? 'Requerida en contrato' : 'Opcional en contrato'} ·{' '}
        {fmtCurrency(m.costMonth, currency)} este mes con value no vacío
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(m.cobertura)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Calidad</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">
            {m.isRequired ? (
              fmtPct(m.calidad)
            ) : (
              <span className="text-muted-foreground text-sm italic">n/a</span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function NonContractCard({ m, currency }: { m: NonContractMetric; currency: string }) {
  return (
    <div className="rounded-xl border p-4">
      <h3 className="font-mono text-base">{m.key}</h3>
      <div className="text-muted-foreground mt-1 text-xs">
        No canónica · firmá si querés medir calidad ·{' '}
        {fmtCurrency(m.costMonth, currency)} este mes con value no vacío
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Cobertura</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(m.cobertura)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs uppercase tracking-wide">Calidad</dt>
          <dd className="mt-1 flex flex-col">
            <span className="text-muted-foreground text-base italic">no aplica</span>
            <span className="text-muted-foreground text-xs">sin contrato</span>
          </dd>
        </div>
      </dl>
    </div>
  );
}
```

- [ ] **Step 2: Branchear en `coverage/page.tsx`**

Editar `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`. Reemplazar la sección que calcula data y pasa a `ByTagView`. Después de cargar `metrics` y `contract`:

```typescript
import { firstOfMonth, dateLit } from '@/lib/util/sql-dates';
import { getSingleKeyCoverage } from '@/lib/fabric/queries/tag-coverage';

// ...dentro de la función page después de obtener metrics, contract, selectedKey, subFilter...

const contractKeyNames = contract?.keys.map((k) => k.name) ?? [];
let nonContractMetric: { key: string; cobertura: number; costMonth: number } | null = null;
if (selectedKey && !contractKeyNames.includes(selectedKey) && view === 'by-tag') {
  const single = await getSingleKeyCoverage({
    keyName: selectedKey,
    monthStartISO: dateLit(firstOfMonth()),
    subAccountId: subFilter ?? undefined,
  });
  nonContractMetric = { key: selectedKey, ...single };
}
```

Y cambiar el render:

```tsx
{
  view === 'by-tag' && (
    <ByTagView
      byKey={metrics.byKey}
      contractKeyNames={contractKeyNames}
      selectedKey={selectedKey}
      currency={currency}
      nonContractMetric={nonContractMetric}
    />
  );
}
```

- [ ] **Step 3: Verificar tests + typecheck**

```bash
pnpm --filter web typecheck
pnpm --filter web test
```

Expected: pasa.

- [ ] **Step 4: Smoke local del branching**

Con `USE_FAKE_DATA=true pnpm dev`, navegar a `/tag-quality/coverage?view=by-tag` y:

- Elegir una key del grupo "Canónicas del contrato" → card normal con Cobertura% + Calidad%
- Elegir una key del grupo "Otras detectadas" → card con hint "No canónica · firmá si querés medir calidad", Cobertura con número real, Calidad muestra "no aplica · sin contrato"

(Si `USE_FAKE_DATA` no tiene detected tags reales, este step puede mostrar dropdown vacío para "Otras detectadas". Aceptable — el branching de la página igual se ejerce vía URL `?key=AlgunaKeyDetectada`.)

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/coverage/page.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/coverage/_components/by-tag-view.tsx
git commit -m "feat(tag-quality): by-tag view supports non-canonical detected keys (Plan 2.5 Fix B)"
```

---

## Task 7: Fix D — `TagQualityControls` dropdown dinámico

**Files:**

- Modify: `apps/web/src/components/tag-quality/tag-quality-controls.tsx`

- [ ] **Step 1: Reescribir el componente con fetch + fallback**

Reemplazar el contenido completo de `apps/web/src/components/tag-quality/tag-quality-controls.tsx` por:

```typescript
'use client';

import { useEffect, useState } from 'react';
import { useQueryStates, parseAsString } from 'nuqs';

interface DetectedTag {
  tag_key: string;
  total_cost: number;
  values_count: number;
}

const FALLBACK_OPTIONS = ['Application_Service', 'Environment'];

export function TagQualityControls() {
  const [options, setOptions] = useState<string[]>(FALLBACK_OPTIONS);
  const [{ tag }, setState] = useQueryStates(
    { tag: parseAsString.withDefault('Application_Service') },
    { shallow: false },
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/tag-contract/detected-tags')
      .then((r) => r.json())
      .then((data: { detected?: DetectedTag[] }) => {
        if (cancelled) return;
        const fetched = (data.detected ?? []).map((d) => d.tag_key);
        if (fetched.length > 0) setOptions(fetched);
        // si fetched vacío, mantenemos FALLBACK_OPTIONS
      })
      .catch(() => {
        // En error, FALLBACK_OPTIONS ya está como default
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col">
      <label className="text-muted-foreground text-xs">Tag clave</label>
      <select
        value={tag}
        onChange={(e) => setState({ tag: e.target.value })}
        className="h-7 rounded border px-2 text-sm"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}
```

- [ ] **Step 2: Verificar typecheck + tests**

```bash
pnpm --filter web typecheck
pnpm --filter web test
```

Expected: pasa.

- [ ] **Step 3: Smoke local del dropdown dinámico**

Con `USE_FAKE_DATA=true pnpm dev`, navegar a `/tag-quality/consistency` y a `/tag-quality/alignment`:

- Dropdown muestra opciones reales (no solo `Application_Service` + `Environment`)
- Cambiar la opción actualiza la URL `?tag=...`
- (Con USE_FAKE_DATA puede caer al fallback — aceptable)

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/tag-quality/tag-quality-controls.tsx
git commit -m "feat(tag-quality): dynamic detected-tags dropdown in Consistencia + Alignment (Plan 2.5 Fix D)"
```

---

## Task 8: Verificación final + build Next.js

**Files:**

- N/A (verification)

- [ ] **Step 1: Run full test suite**

```bash
pnpm --filter web test
```

Expected: pasan TODOS. El total debe ser ~210+ (los 207 originales + 4-7 tests nuevos del hotfix).

- [ ] **Step 2: Run typecheck**

```bash
pnpm --filter web typecheck
```

Expected: 0 errores.

- [ ] **Step 3: Run Next.js build (boundary check)**

Esto es el check crítico que vitest+typecheck no atrapan (RSC boundary errors). Memoria `feedback_next16_build_check`:

```bash
pnpm --filter web build
```

Expected: build OK. Si falla por límite RSC/Client, revisar imports.

- [ ] **Step 4: Smoke local end-to-end**

Con `USE_FAKE_DATA=true pnpm dev` (o si MFA disponible, USE_FAKE_DATA=false contra prod):

1. `/tag-quality/overview` — pill Calidad muestra `—` si el contrato actual (Owner sin values) — esto valida Fix A.
2. `/tag-quality/overview?sub=<id>` — métricas filtran a esa sub (Fix C).
3. `/tag-quality/coverage?view=by-tag` — seleccionar key canónica funciona; seleccionar key no canónica muestra Cobertura real + "no aplica" en Calidad (Fix B).
4. `/tag-quality/coverage?view=matrix` — fila de Owner muestra Cobertura% + Calidad "n/a" italic (Fix A propagado a matrix).
5. `/tag-quality/consistency` — dropdown con > 2 opciones (Fix D).

- [ ] **Step 5: Pushear branch + abrir PR**

```bash
git push -u origin <worktree-branch-name>
gh pr create --title "Tag Quality Plan 2.5 — hotfix bugs Plan 2 + Consistencia dropdown" \
  --body "$(cat <<'EOF'
## Summary

Plan 2.5 hotfix: 3 bugs reales de Plan 2 (LIVE 2026-05-31) + 1 plus barato.

- **Fix A**: Calidad excluye keys required-sin-values del cómputo. Cliente ya no ve `100%` falso cuando su única required (Owner) tiene values rotos.
- **Fix B**: Pestaña "Por tag específico" ahora muestra Cobertura+$ real para keys no canónicas detectadas en silver (sin contrato → Calidad "no aplica").
- **Fix C**: Dropdown Subscription se movió al layout `/tag-quality/*` (filtra Overview + Cobertura). `?sub=` propaga al SQL.
- **Fix D (plus)**: `TagQualityControls` (Consistencia + Alignment) ahora trae el dropdown desde `/api/tag-contract/detected-tags` (no más 2 opciones hardcoded).

Brief: `docs/superpowers/plans/2026-05-31-tag-quality-plan-2-5-hotfix-brief.md`
Plan: `docs/superpowers/plans/2026-05-31-tag-quality-plan-2-5-hotfix.md`

## Test plan

- [x] Tests vitest: +4-7 nuevos, todos pasan
- [x] Typecheck OK
- [x] `pnpm --filter web build` OK (RSC boundary verificado)
- [ ] Smoke local: 5 escenarios listados en Task 8 step 4

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

---

## Self-Review Checklist (autor del plan)

1. ✅ **Spec coverage**: las 4 decisiones del brainstorm (Anexo del brief) tienen tareas asignadas: A→T1, C→T2+T3+T4, B→T5+T6, D→T7.
2. ✅ **Placeholder scan**: cada step tiene código exacto o comando exacto; sin TBD/TODO.
3. ✅ **Type consistency**:
   - `BuildArgs.subAccountId?: string` (T2) → consumido en `runTagCoverage` (T2) y en service (T3).
   - `SubFilterBar` exporta named export → import nombrado en layout (T4).
   - `NonContractMetric` shape `{key, cobertura, costMonth}` (T5/T6) coincide entre query y vista.
   - `getSingleKeyCoverage` retorna `{cobertura, costMonth}` (T5) → consumido directo en page (T6).
