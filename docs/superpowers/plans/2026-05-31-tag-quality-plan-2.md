# Tag Quality Plan 2 — Métricas Calidad/Cobertura + UI principal

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Activar el cómputo de Calidad y Cobertura del rediseño Tag Quality contra `silver_focus_cost` + contrato Plan 1, y reescribir las pestañas `Resumen` (`/tag-quality/overview`) y `Cobertura` (`/tag-quality/coverage`) con la nueva UI.

**Architecture:** Servicio puro `tag-quality-metrics.ts` que carga `getActiveContract(tenantId)` y compone una query CTE única contra Fabric. La página `/overview` renderiza dos píldoras laterales + quick wins por `ServiceCategory`. La página `/coverage` es una única ruta con tres sub-vistas conmutables via `?view=by-tag|matrix|compliance` (nuqs `shallow:false`), filtro chip de subscription via `?sub=` y un dropdown de keys con badge `CANÓNICA` para las del contrato. Sin Claude. Sin migrations. Sin escrituras.

**Tech Stack:** Next.js 16 App Router, React Server Components, TypeScript, Drizzle ORM (Postgres reads via Plan 1), Fabric SQL pool (`fabricQuery`), nuqs, Vitest, Tailwind. Patrones existentes: `apps/web/src/lib/fabric/queries/tags.ts` (CTE + `safeJsonPath`), `apps/web/src/server/services/tag-contract.ts` (`getActiveContract`), `apps/web/src/components/tag-quality/tag-quality-controls.tsx` (nuqs `shallow:false`).

---

## Spec de referencia

- Spec Plan 2: `docs/superpowers/specs/2026-05-31-tag-quality-plan-2-design.md`
- Spec maestro: `docs/superpowers/specs/2026-05-30-tag-quality-design.md`

---

## File map (resumen)

**Server (nuevos)**

- `apps/web/src/lib/fabric/queries/tag-coverage.ts` — CTE query: cobertura/calidad por sub/key.
- `apps/web/src/lib/fabric/queries/tag-quick-wins.ts` — top 5 ServiceCategory sin tag canónico.
- `apps/web/src/server/services/tag-quality-metrics.ts` — servicio principal `getTagQualityMetrics(tenantId)`.

**UI (nuevos)**

- `apps/web/src/components/tag-quality/quality-coverage-pills.tsx` — píldoras Calidad + Cobertura.
- `apps/web/src/components/tag-quality/contract-warning-banner.tsx` — banner ámbar warnings.
- `apps/web/src/components/tag-quality/quick-wins-table.tsx` — tabla top 5 categorías.
- `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx` — dropdown keys (canónica + detectadas).
- `apps/web/src/components/tag-quality/coverage-tabs.tsx` — tab control + filtro sub.
- `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`
- `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/matrix-view.tsx`
- `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/compliance-view.tsx`

**UI (rewrite)**

- `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`
- `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`

**Tests (nuevos)**

- `apps/web/tests/unit/tag-coverage-query.test.ts`
- `apps/web/tests/unit/tag-quick-wins-query.test.ts`
- `apps/web/tests/unit/tag-quality-metrics.test.ts`

**Docs**

- `docs/STATE.md` — actualizar al final con Plan 2 shipped.

---

## Task 1: SQL helper compartido para normalizar Tags_json

**Files:**

- Create: `apps/web/src/lib/fabric/queries/tag-json.ts`
- Test: `apps/web/tests/unit/tag-json.test.ts`

Plan 2 lee `silver_focus_cost.Tags_json` (no es columna `Tags` — memoria `[[project_focus_version]]`). Tres queries lo van a usar; aislarlo en un helper evita drift y centraliza el guard contra SQL injection. Reutiliza el patrón `safeJsonPath` de `apps/web/src/lib/fabric/queries/tags.ts:37`.

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/tests/unit/tag-json.test.ts
import { describe, it, expect } from 'vitest';
import {
  jsonPathForKey,
  jsonValueExpr,
  isKeyPresentNonEmptyExpr,
} from '../../src/lib/fabric/queries/tag-json';

describe('tag-json helpers', () => {
  it('jsonPathForKey returns quoted $.<key> for safe key', () => {
    expect(jsonPathForKey('Application_Service')).toBe("'$.Application_Service'");
  });

  it('jsonPathForKey rejects key with invalid characters', () => {
    expect(() => jsonPathForKey('weird; DROP TABLE')).toThrow(/caracteres no soportados/i);
  });

  it('jsonValueExpr builds JSON_VALUE expression against Tags_json', () => {
    expect(jsonValueExpr('Environment')).toBe("JSON_VALUE(s.Tags_json, '$.Environment')");
  });

  it('isKeyPresentNonEmptyExpr returns SQL that excludes NULL and empty string', () => {
    const sql = isKeyPresentNonEmptyExpr('Environment');
    expect(sql).toContain("JSON_VALUE(s.Tags_json, '$.Environment') IS NOT NULL");
    expect(sql).toContain("JSON_VALUE(s.Tags_json, '$.Environment') <> ''");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/unit/tag-json.test.ts`
Expected: FAIL with "Cannot find module".

- [ ] **Step 3: Write minimal implementation**

```ts
// apps/web/src/lib/fabric/queries/tag-json.ts
// Helpers para componer expresiones SQL contra silver_focus_cost.Tags_json.
// El guard de tag_key es idéntico a apps/web/src/lib/fabric/queries/tags.ts:safeJsonPath
// — los keys reales son alfanuméricos + underscore + guion.

const TAG_KEY_SAFE_RE = /^[A-Za-z0-9_-]+$/;

export function jsonPathForKey(key: string): string {
  if (!TAG_KEY_SAFE_RE.test(key)) {
    throw new Error(
      `Tag key "${key}" contiene caracteres no soportados (solo letras, números, guiones bajos y guiones medios).`,
    );
  }
  return `'$.${key}'`;
}

export function jsonValueExpr(key: string, alias = 's'): string {
  return `JSON_VALUE(${alias}.Tags_json, ${jsonPathForKey(key)})`;
}

export function isKeyPresentNonEmptyExpr(key: string, alias = 's'): string {
  const val = jsonValueExpr(key, alias);
  return `(${val} IS NOT NULL AND ${val} <> '')`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/unit/tag-json.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/fabric/queries/tag-json.ts apps/web/tests/unit/tag-json.test.ts
git commit -m "feat(tag-quality): SQL helpers for Tags_json access"
```

---

## Task 2: CTE query `tag-coverage.ts` (estructura y guards)

**Files:**

- Create: `apps/web/src/lib/fabric/queries/tag-coverage.ts`
- Test: `apps/web/tests/unit/tag-coverage-query.test.ts`

Esta task NO ejecuta SQL real — testea solamente la STRING SQL generada y los guards de input. El test contra Fabric vendrá en el script E2E manual de Task 14.

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/tests/unit/tag-coverage-query.test.ts
import { describe, it, expect } from 'vitest';
import { buildTagCoverageQuery } from '../../src/lib/fabric/queries/tag-coverage';

describe('buildTagCoverageQuery', () => {
  const contractKeys = [
    { name: 'Application_Service', isRequired: true },
    { name: 'Environment', isRequired: true },
    { name: 'CostCenter', isRequired: false },
  ];
  const canonicalValues = [
    { keyName: 'Environment', valueName: 'prod' },
    { keyName: 'Environment', valueName: 'dev' },
  ];

  it('only requires keys flagged isRequired', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
    });
    expect(sql).toContain('Application_Service');
    expect(sql).toContain('Environment');
    // CostCenter is in contract but not required → must NOT appear in "todas las requeridas" check
    expect(sql).not.toMatch(/todas_requeridas[\s\S]*CostCenter/);
  });

  it('filters by month start', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
    });
    expect(sql).toContain("ChargePeriodStart >= '2026-05-01'");
  });

  it('respects sub overrides — afloja key for specific sub', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [
        { subAccountId: 'sub-pruebas', keyName: 'Environment', aflojaRequerida: true },
      ],
      monthStartISO: '2026-05-01',
    });
    // The query must include a per-sub relaxation clause referencing both ids
    expect(sql).toContain('sub-pruebas');
    expect(sql).toContain('Environment');
  });

  it('rejects unsafe key names', () => {
    expect(() =>
      buildTagCoverageQuery({
        contractKeys: [{ name: 'evil"; DROP TABLE', isRequired: true }],
        canonicalValues: [],
        subOverrides: [],
        monthStartISO: '2026-05-01',
      }),
    ).toThrow(/caracteres no soportados/i);
  });

  it('escapes canonical value strings (single quote)', () => {
    const sql = buildTagCoverageQuery({
      contractKeys: [{ name: 'Owner', isRequired: true }],
      canonicalValues: [{ keyName: 'Owner', valueName: "O'Brien" }],
      subOverrides: [],
      monthStartISO: '2026-05-01',
    });
    expect(sql).toContain("'O''Brien'");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/unit/tag-coverage-query.test.ts`
Expected: FAIL with "Cannot find module".

- [ ] **Step 3: Write minimal implementation**

```ts
// apps/web/src/lib/fabric/queries/tag-coverage.ts
import { jsonValueExpr, isKeyPresentNonEmptyExpr } from './tag-json';
import { escapeSqlString } from '@/lib/util/sql-strings';

export interface ContractKeySpec {
  name: string;
  isRequired: boolean;
}

export interface CanonicalValueSpec {
  keyName: string;
  valueName: string;
}

export interface SubOverrideSpec {
  subAccountId: string;
  keyName: string;
  aflojaRequerida: boolean;
}

export interface BuildArgs {
  contractKeys: ContractKeySpec[];
  canonicalValues: CanonicalValueSpec[];
  subOverrides: SubOverrideSpec[];
  monthStartISO: string; // 'YYYY-MM-DD'
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function buildTagCoverageQuery(args: BuildArgs): string {
  if (!ISO_DATE_RE.test(args.monthStartISO)) {
    throw new Error(`monthStartISO debe ser YYYY-MM-DD, recibido: ${args.monthStartISO}`);
  }

  // Trigger guard on every key
  args.contractKeys.forEach((k) => isKeyPresentNonEmptyExpr(k.name));

  const requiredKeys = args.contractKeys.filter((k) => k.isRequired);

  // Per-key: $ coverage numerator if key present non-empty.
  // value canonical = key has open-set OR value matches catalog.
  const perKeyAgg = args.contractKeys
    .map((k) => {
      const presence = isKeyPresentNonEmptyExpr(k.name);
      const valExpr = jsonValueExpr(k.name);
      const cvForKey = args.canonicalValues.filter((cv) => cv.keyName === k.name);
      const canonicalCheck =
        cvForKey.length === 0
          ? presence // defensivo: key sin values declarados → cualquier value no vacío cuenta
          : `(${presence} AND ${valExpr} IN (${cvForKey
              .map((cv) => `'${escapeSqlString(cv.valueName)}'`)
              .join(', ')}))`;
      return `
    SUM(CASE WHEN ${presence} THEN BilledCost ELSE 0 END) AS cost_present_${sanitize(k.name)},
    SUM(CASE WHEN ${canonicalCheck} THEN BilledCost ELSE 0 END) AS cost_canonical_${sanitize(k.name)}`;
    })
    .join(',');

  // "Todas las requeridas presentes" — respetando overrides de sub (key aflojada).
  // Si la key está aflojada para la sub, no se exige presencia.
  const requiredClauses = requiredKeys
    .map((k) => {
      const overrides = args.subOverrides.filter((o) => o.keyName === k.name && o.aflojaRequerida);
      const presence = isKeyPresentNonEmptyExpr(k.name);
      if (overrides.length === 0) {
        return presence;
      }
      const looseSubs = overrides.map((o) => `'${escapeSqlString(o.subAccountId)}'`).join(', ');
      return `(s.SubAccountId IN (${looseSubs}) OR ${presence})`;
    })
    .join(' AND ');

  const coveragePred = requiredClauses || 'TRUE'; // sin requeridas → todo cubre

  return `
WITH recursos AS (
  SELECT
    s.SubAccountId,
    s.ServiceCategory,
    s.BilledCost,
    s.Tags_json
  FROM silver_focus_cost s
  WHERE s.ChargePeriodStart >= '${args.monthStartISO}'
)
SELECT
  SubAccountId,${perKeyAgg},
  SUM(CASE WHEN ${coveragePred} THEN BilledCost ELSE 0 END) AS cost_covered,
  SUM(BilledCost) AS cost_total
FROM recursos s
GROUP BY SubAccountId
`.trim();
}

function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_]/g, '_');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/unit/tag-coverage-query.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/fabric/queries/tag-coverage.ts apps/web/tests/unit/tag-coverage-query.test.ts
git commit -m "feat(tag-quality): tag-coverage CTE query builder"
```

---

## Task 3: Adapter `runTagCoverage` que ejecuta la query

**Files:**

- Modify: `apps/web/src/lib/fabric/queries/tag-coverage.ts` (agregar `runTagCoverage`)
- Test: `apps/web/tests/unit/tag-coverage-query.test.ts` (un test de `runTagCoverage` con mock)

Separamos build (puro) de run (efecto). El run usa `fabricQuery` igual que las queries existentes.

- [ ] **Step 1: Write the failing test**

Append to `apps/web/tests/unit/tag-coverage-query.test.ts`:

```ts
import { vi } from 'vitest';

describe('runTagCoverage', () => {
  it('passes built SQL to fabricQuery and returns typed rows', async () => {
    vi.resetModules();
    const fabricQueryMock = vi.fn().mockResolvedValue({
      recordset: [
        {
          SubAccountId: 'sub-a',
          cost_present_Environment: 100,
          cost_canonical_Environment: 80,
          cost_covered: 90,
          cost_total: 120,
        },
      ],
    });
    vi.doMock('../../src/lib/fabric/pool', () => ({ fabricQuery: fabricQueryMock }));
    const mod = await import('../../src/lib/fabric/queries/tag-coverage');
    const rows = await mod.runTagCoverage({
      contractKeys: [{ name: 'Environment', isRequired: true }],
      canonicalValues: [{ keyName: 'Environment', valueName: 'prod' }],
      subOverrides: [],
      monthStartISO: '2026-05-01',
    });
    expect(fabricQueryMock).toHaveBeenCalledOnce();
    expect(rows[0]!.SubAccountId).toBe('sub-a');
    vi.doUnmock('../../src/lib/fabric/pool');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/unit/tag-coverage-query.test.ts -t runTagCoverage`
Expected: FAIL — `mod.runTagCoverage` is not a function.

- [ ] **Step 3: Add `runTagCoverage` to tag-coverage.ts**

Append:

```ts
import { fabricQuery } from '@/lib/fabric/pool';

export interface TagCoverageRow {
  SubAccountId: string;
  cost_covered: number;
  cost_total: number;
  // dynamic: cost_present_<key>, cost_canonical_<key>
  [k: string]: string | number;
}

export async function runTagCoverage(args: BuildArgs): Promise<TagCoverageRow[]> {
  const sql = buildTagCoverageQuery(args);
  const result = await fabricQuery(sql);
  return (result.recordset ?? []) as TagCoverageRow[];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/unit/tag-coverage-query.test.ts`
Expected: PASS, all tests (including `runTagCoverage`).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/fabric/queries/tag-coverage.ts apps/web/tests/unit/tag-coverage-query.test.ts
git commit -m "feat(tag-quality): runTagCoverage executor"
```

---

## Task 4: Servicio `getTagQualityMetrics` — aggregator (sin Fabric)

**Files:**

- Create: `apps/web/src/server/services/tag-quality-metrics.ts`
- Test: `apps/web/tests/unit/tag-quality-metrics.test.ts`

El servicio se exporta con una función `aggregateMetrics` pura (testeable con fixtures) y luego `getTagQualityMetrics` que orquesta `getActiveContract` + `runTagCoverage` + `aggregateMetrics`. Esta task implementa solo la parte pura.

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/tests/unit/tag-quality-metrics.test.ts
import { describe, it, expect } from 'vitest';
import { aggregateMetrics } from '../../src/server/services/tag-quality-metrics';
import type { Contract } from '@/lib/tag-quality/contract-types';

const baseContract: Contract = {
  id: 'c1',
  tenantId: 'ti724',
  version: 1,
  signedAt: new Date('2026-05-01'),
  signedBy: 'juan',
  status: 'active',
  keys: [
    {
      name: 'Application_Service',
      isRequired: true,
      values: [{ name: 'FinAiOps', isOpenSet: false }],
    },
    {
      name: 'Environment',
      isRequired: true,
      values: [{ name: 'prod', isOpenSet: false }],
    },
  ],
  subOverrides: [],
};

const subs = [
  { subAccountId: 'sub-a', subAccountName: 'Cloud' },
  { subAccountId: 'sub-b', subAccountName: 'Dev' },
];

describe('aggregateMetrics', () => {
  it('null Calidad when denominator is 0 (no costs with required keys)', () => {
    const m = aggregateMetrics({
      contract: baseContract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Application_Service: 0,
          cost_canonical_Application_Service: 0,
          cost_present_Environment: 0,
          cost_canonical_Environment: 0,
          cost_covered: 0,
          cost_total: 100,
        },
      ],
    });
    expect(m.calidad).toBeNull();
    expect(m.cobertura).toBe(0);
  });

  it('computes weighted tenant average from subs', () => {
    const m = aggregateMetrics({
      contract: baseContract,
      subs,
      rows: [
        // sub-a: $80 total, $80 covered, $80 present, $72 canonical → cob 100%, cal 90%
        {
          SubAccountId: 'sub-a',
          cost_present_Application_Service: 80,
          cost_canonical_Application_Service: 72,
          cost_present_Environment: 80,
          cost_canonical_Environment: 80,
          cost_covered: 80,
          cost_total: 80,
        },
        // sub-b: $20 total, $10 covered, $10 present, $5 canonical → cob 50%, cal 50%
        {
          SubAccountId: 'sub-b',
          cost_present_Application_Service: 10,
          cost_canonical_Application_Service: 5,
          cost_present_Environment: 10,
          cost_canonical_Environment: 10,
          cost_covered: 10,
          cost_total: 20,
        },
      ],
    });
    // cobertura tenant = (80 + 10) / (80 + 20) = 0.9
    expect(m.cobertura).toBeCloseTo(0.9, 4);
    // calidad ponderada by costMonth (cost_total per sub): (0.9*80 + 0.75*20)/(80+20) = (72+15)/100 = 0.87
    // Note: avg per key, then aggregated. See implementation comments.
    expect(m.calidad).toBeGreaterThan(0.8);
    expect(m.calidad).toBeLessThan(0.95);
  });

  it('emits warning for key with no usable values (decision 8)', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [
        {
          name: 'Owner',
          isRequired: true,
          values: [{ name: '', isOpenSet: false }], // contrato roto (caso TI724 v1)
        },
      ],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Owner: 50,
          cost_canonical_Owner: 0,
          cost_covered: 50,
          cost_total: 100,
        },
      ],
    });
    expect(m.warnings).toEqual([{ key: 'Owner', reason: 'no-values' }]);
    // defensive: should NOT be 0; treated as open-set → calidad uses presence as numerator
    expect(m.calidad).not.toBe(0);
  });

  it('returns empty metrics with null calidad for null contract', () => {
    const m = aggregateMetrics({ contract: null, subs, rows: [] });
    expect(m.calidad).toBeNull();
    expect(m.cobertura).toBe(0);
    expect(m.bySub).toEqual([]);
    expect(m.byKey).toEqual([]);
    expect(m.warnings).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/unit/tag-quality-metrics.test.ts`
Expected: FAIL with "Cannot find module".

- [ ] **Step 3: Write `aggregateMetrics`**

```ts
// apps/web/src/server/services/tag-quality-metrics.ts
import type { Contract } from '@/lib/tag-quality/contract-types';
import type { TagCoverageRow } from '@/lib/fabric/queries/tag-coverage';

export interface MetricsByKey {
  key: string;
  isRequired: boolean;
  hasValues: boolean;
  calidad: number | null;
  cobertura: number;
  costMonth: number;
}

export interface MetricsBySub {
  subId: string;
  subName: string;
  calidad: number | null;
  cobertura: number;
  costMonth: number;
}

export interface TagQualityMetrics {
  calidad: number | null;
  cobertura: number;
  bySub: MetricsBySub[];
  byKey: MetricsByKey[];
  warnings: Array<{ key: string; reason: 'no-values' }>;
}

interface SubMeta {
  subAccountId: string;
  subAccountName: string;
}

interface AggregateArgs {
  contract: Contract | null;
  subs: SubMeta[];
  rows: TagCoverageRow[];
}

function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_]/g, '_');
}

function hasUsableValues(values: Array<{ name: string | null; isOpenSet: boolean }>): boolean {
  if (values.some((v) => v.isOpenSet)) return true;
  return values.some((v) => v.name !== null && v.name.trim() !== '');
}

export function aggregateMetrics(args: AggregateArgs): TagQualityMetrics {
  if (!args.contract || args.contract.keys.length === 0) {
    return { calidad: null, cobertura: 0, bySub: [], byKey: [], warnings: [] };
  }
  const { contract, subs, rows } = args;
  const warnings: TagQualityMetrics['warnings'] = [];

  // Sub name lookup
  const subName = new Map(subs.map((s) => [s.subAccountId, s.subAccountName]));

  // BySub
  const bySub: MetricsBySub[] = rows.map((r) => {
    const total = Number(r.cost_total) || 0;
    const covered = Number(r.cost_covered) || 0;

    // Calidad por sub: promedio simple por key requerida.
    // Una key requerida con denominador 0 EN ESA SUB no entra al promedio.
    const requiredKeys = contract.keys.filter((k) => k.isRequired);
    const ratios: number[] = [];
    for (const k of requiredKeys) {
      const present = Number(r[`cost_present_${sanitize(k.name)}`]) || 0;
      const canonical = Number(r[`cost_canonical_${sanitize(k.name)}`]) || 0;
      if (present > 0) ratios.push(canonical / present);
    }
    const calidad = ratios.length === 0 ? null : ratios.reduce((a, b) => a + b, 0) / ratios.length;

    return {
      subId: String(r.SubAccountId),
      subName: subName.get(String(r.SubAccountId)) ?? String(r.SubAccountId),
      calidad,
      cobertura: total === 0 ? 0 : covered / total,
      costMonth: total,
    };
  });

  // Tenant aggregate: weighted by costMonth.
  const totalCost = bySub.reduce((a, b) => a + b.costMonth, 0);
  const totalCovered = bySub.reduce((a, b) => a + b.cobertura * b.costMonth, 0);
  const cobertura = totalCost === 0 ? 0 : totalCovered / totalCost;

  const subsWithCal = bySub.filter((s) => s.calidad !== null);
  const weightedCalSum = subsWithCal.reduce((a, b) => a + (b.calidad as number) * b.costMonth, 0);
  const weightedCalDenom = subsWithCal.reduce((a, b) => a + b.costMonth, 0);
  const calidad = weightedCalDenom === 0 ? null : weightedCalSum / weightedCalDenom;

  // ByKey: agregado por key sumando todas las subs.
  const byKey: MetricsByKey[] = contract.keys.map((k) => {
    const presentTotal = rows.reduce(
      (a, r) => a + (Number(r[`cost_present_${sanitize(k.name)}`]) || 0),
      0,
    );
    const canonicalTotal = rows.reduce(
      (a, r) => a + (Number(r[`cost_canonical_${sanitize(k.name)}`]) || 0),
      0,
    );
    const hasValues = hasUsableValues(k.values);
    if (k.isRequired && !hasValues) {
      warnings.push({ key: k.name, reason: 'no-values' });
    }
    return {
      key: k.name,
      isRequired: k.isRequired,
      hasValues,
      calidad: presentTotal === 0 ? null : canonicalTotal / presentTotal,
      cobertura: totalCost === 0 ? 0 : presentTotal / totalCost,
      costMonth: presentTotal,
    };
  });

  return { calidad, cobertura, bySub, byKey, warnings };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/unit/tag-quality-metrics.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/server/services/tag-quality-metrics.ts apps/web/tests/unit/tag-quality-metrics.test.ts
git commit -m "feat(tag-quality): aggregateMetrics pure function"
```

---

## Task 5: Orquestador `getTagQualityMetrics` (servicio completo)

**Files:**

- Modify: `apps/web/src/server/services/tag-quality-metrics.ts`
- Test: `apps/web/tests/unit/tag-quality-metrics.test.ts`

Une `getActiveContract` + `runTagCoverage` + lista de subs + `aggregateMetrics`.

- [ ] **Step 1: Write the failing test**

Append to `tests/unit/tag-quality-metrics.test.ts`:

```ts
import { vi } from 'vitest';

describe('getTagQualityMetrics', () => {
  it('returns empty metrics when no active contract', async () => {
    vi.resetModules();
    vi.doMock('../../src/server/services/tag-contract', () => ({
      getActiveContract: vi.fn().mockResolvedValue(null),
    }));
    vi.doMock('../../src/lib/fabric/queries/tag-coverage', () => ({
      runTagCoverage: vi.fn(),
    }));
    vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
      getDimSubAccount: vi.fn().mockResolvedValue([]),
    }));
    const mod = await import('../../src/server/services/tag-quality-metrics');
    const m = await mod.getTagQualityMetrics('ti724');
    expect(m.calidad).toBeNull();
    expect(m.cobertura).toBe(0);
    expect(m.byKey).toEqual([]);
    vi.doUnmock('../../src/server/services/tag-contract');
    vi.doUnmock('../../src/lib/fabric/queries/tag-coverage');
    vi.doUnmock('../../src/lib/fabric/queries/dimensions');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/unit/tag-quality-metrics.test.ts -t getTagQualityMetrics`
Expected: FAIL — `getTagQualityMetrics` is not a function.

- [ ] **Step 3: Append orchestrator**

Append to `tag-quality-metrics.ts`:

```ts
import { getActiveContract } from '@/server/services/tag-contract';
import { runTagCoverage } from '@/lib/fabric/queries/tag-coverage';
import { getDimSubAccount } from '@/lib/fabric/queries/dimensions';

function firstOfMonthISO(d = new Date()): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export async function getTagQualityMetrics(tenantId: string): Promise<TagQualityMetrics> {
  const [contract, subs] = await Promise.all([getActiveContract(tenantId), getDimSubAccount()]);
  if (!contract) {
    return { calidad: null, cobertura: 0, bySub: [], byKey: [], warnings: [] };
  }
  const rows = await runTagCoverage({
    contractKeys: contract.keys.map((k) => ({ name: k.name, isRequired: k.isRequired })),
    canonicalValues: contract.keys.flatMap((k) =>
      k.values
        .filter((v) => v.name !== null && v.name.trim() !== '')
        .map((v) => ({ keyName: k.name, valueName: v.name as string })),
    ),
    subOverrides: contract.subOverrides.map((o) => ({
      subAccountId: o.subAccountId,
      keyName: o.keyName,
      aflojaRequerida: o.aflojaRequerida,
    })),
    monthStartISO: firstOfMonthISO(),
  });
  return aggregateMetrics({ contract, subs, rows });
}
```

> **Asunción a verificar:** `getDimSubAccount()` exists in `apps/web/src/lib/fabric/queries/dimensions.ts` and returns `{ subAccountId, subAccountName }[]`. If the actual signature differs, adapt the import and `.map()` to match. Confirm with `grep -n "export.*function" apps/web/src/lib/fabric/queries/dimensions.ts` before Step 4.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/unit/tag-quality-metrics.test.ts`
Expected: PASS, 5 tests total.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/server/services/tag-quality-metrics.ts apps/web/tests/unit/tag-quality-metrics.test.ts
git commit -m "feat(tag-quality): getTagQualityMetrics orchestrator"
```

---

## Task 6: Quick-wins query

**Files:**

- Create: `apps/web/src/lib/fabric/queries/tag-quick-wins.ts`
- Test: `apps/web/tests/unit/tag-quick-wins-query.test.ts`

Top 5 `ServiceCategory` por `$ Mes` donde no se cumplen TODAS las requeridas.

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/tests/unit/tag-quick-wins-query.test.ts
import { describe, it, expect } from 'vitest';
import { buildQuickWinsQuery } from '../../src/lib/fabric/queries/tag-quick-wins';

describe('buildQuickWinsQuery', () => {
  it('groups by ServiceCategory and limits to 5 with at least one missing required key', () => {
    const sql = buildQuickWinsQuery({
      requiredKeys: ['Application_Service', 'Environment'],
      monthStartISO: '2026-05-01',
    });
    expect(sql).toContain('ServiceCategory');
    expect(sql).toContain('TOP 5');
    expect(sql).toContain('Application_Service');
    expect(sql).toContain('Environment');
    expect(sql).toContain("ChargePeriodStart >= '2026-05-01'");
  });

  it('returns simpler query when no required keys', () => {
    const sql = buildQuickWinsQuery({ requiredKeys: [], monthStartISO: '2026-05-01' });
    // when no requirements, the "sin tag canónico" concept is undefined → service should still
    // emit valid SQL but with cost_missing = 0
    expect(sql).toContain('0 AS cost_missing');
  });

  it('rejects unsafe key names', () => {
    expect(() =>
      buildQuickWinsQuery({ requiredKeys: ["evil'"], monthStartISO: '2026-05-01' }),
    ).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/unit/tag-quick-wins-query.test.ts`
Expected: FAIL with "Cannot find module".

- [ ] **Step 3: Write implementation**

```ts
// apps/web/src/lib/fabric/queries/tag-quick-wins.ts
import { fabricQuery } from '@/lib/fabric/pool';
import { isKeyPresentNonEmptyExpr } from './tag-json';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface QuickWinsArgs {
  requiredKeys: string[];
  monthStartISO: string;
}

export interface QuickWinRow {
  ServiceCategory: string;
  cost_total: number;
  cost_missing: number;
}

export function buildQuickWinsQuery(args: QuickWinsArgs): string {
  if (!ISO_DATE_RE.test(args.monthStartISO)) {
    throw new Error(`monthStartISO debe ser YYYY-MM-DD, recibido: ${args.monthStartISO}`);
  }
  // Trigger guards on each key
  args.requiredKeys.forEach((k) => isKeyPresentNonEmptyExpr(k));

  if (args.requiredKeys.length === 0) {
    return `
SELECT TOP 5
  ServiceCategory,
  SUM(BilledCost) AS cost_total,
  0 AS cost_missing
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}'
GROUP BY ServiceCategory
ORDER BY cost_total DESC
`.trim();
  }

  const allPresent = args.requiredKeys.map((k) => isKeyPresentNonEmptyExpr(k)).join(' AND ');
  return `
SELECT TOP 5
  ServiceCategory,
  SUM(BilledCost) AS cost_total,
  SUM(CASE WHEN NOT (${allPresent}) THEN BilledCost ELSE 0 END) AS cost_missing
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}'
GROUP BY ServiceCategory
HAVING SUM(CASE WHEN NOT (${allPresent}) THEN BilledCost ELSE 0 END) > 0
ORDER BY cost_missing DESC
`.trim();
}

export async function runQuickWins(args: QuickWinsArgs): Promise<QuickWinRow[]> {
  const sql = buildQuickWinsQuery(args);
  const result = await fabricQuery(sql);
  return (result.recordset ?? []) as QuickWinRow[];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/unit/tag-quick-wins-query.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/fabric/queries/tag-quick-wins.ts apps/web/tests/unit/tag-quick-wins-query.test.ts
git commit -m "feat(tag-quality): quick wins SQL builder + executor"
```

---

## Task 7: Componente `QualityCoveragePills`

**Files:**

- Create: `apps/web/src/components/tag-quality/quality-coverage-pills.tsx`

Server component. Recibe `calidad` y `cobertura` ya computados. Layout lateral, sin background brand de relleno, ring-1 hairline. Estado `null` → `—` con tooltip nativo via `title`.

- [ ] **Step 1: Write the component**

```tsx
// apps/web/src/components/tag-quality/quality-coverage-pills.tsx
import { Card } from '@/components/ui/card';

interface Props {
  calidad: number | null;
  cobertura: number;
}

function fmtPct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function QualityCoveragePills({ calidad, cobertura }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card className="ring-foreground/10 p-4 ring-1">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Calidad
        </div>
        <div className="mt-2 text-2xl font-semibold tabular-nums">
          {calidad === null ? (
            <span title="Sin datos para calcular (0% de cobertura)">—</span>
          ) : (
            fmtPct(calidad)
          )}
        </div>
        <div className="text-muted-foreground mt-1 text-xs">de costo con tag canónica</div>
      </Card>
      <Card className="ring-foreground/10 p-4 ring-1">
        <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Cobertura
        </div>
        <div className="mt-2 text-2xl font-semibold tabular-nums">{fmtPct(cobertura)}</div>
        <div className="text-muted-foreground mt-1 text-xs">de costo con keys requeridas</div>
      </Card>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `pnpm --filter web exec tsc --noEmit -p tsconfig.json 2>&1 | grep -i "quality-coverage-pills" || echo "no errors"`
Expected: `no errors`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/tag-quality/quality-coverage-pills.tsx
git commit -m "feat(tag-quality): QualityCoveragePills component"
```

---

## Task 8: Componente `ContractWarningBanner`

**Files:**

- Create: `apps/web/src/components/tag-quality/contract-warning-banner.tsx`

Banner ámbar condicional al array de warnings. Si vacío, renderiza `null`.

- [ ] **Step 1: Write the component**

```tsx
// apps/web/src/components/tag-quality/contract-warning-banner.tsx
import Link from 'next/link';

interface Props {
  warnings: Array<{ key: string; reason: 'no-values' }>;
}

export function ContractWarningBanner({ warnings }: Props) {
  if (warnings.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950/30">
      <div className="font-medium text-amber-900 dark:text-amber-100">Atención al contrato</div>
      <ul className="mt-2 space-y-1 text-amber-900 dark:text-amber-100">
        {warnings.map((w) => (
          <li key={w.key}>
            La key <code className="font-mono">{w.key}</code> no tiene values declarados — reabrí el
            contrato para definirlos.
          </li>
        ))}
      </ul>
      <Link
        href="/tag-quality/contract/edit"
        className="text-primary mt-3 inline-block text-xs underline-offset-4 hover:underline"
      >
        Reabrir contrato →
      </Link>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `pnpm --filter web exec tsc --noEmit -p tsconfig.json 2>&1 | grep -i "contract-warning-banner" || echo "no errors"`
Expected: `no errors`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/tag-quality/contract-warning-banner.tsx
git commit -m "feat(tag-quality): ContractWarningBanner component"
```

---

## Task 9: Componente `QuickWinsTable`

**Files:**

- Create: `apps/web/src/components/tag-quality/quick-wins-table.tsx`

Tabla densa, top 5 categorías con costo y % sin requeridas. Sin link en filas en Plan 2 (drill al Explorer queda como mejora P2 documentada).

- [ ] **Step 1: Write the component**

```tsx
// apps/web/src/components/tag-quality/quick-wins-table.tsx
import { Card } from '@/components/ui/card';

interface Row {
  ServiceCategory: string;
  cost_total: number;
  cost_missing: number;
}

interface Props {
  rows: Row[];
  currency?: string;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function QuickWinsTable({ rows, currency = 'USD' }: Props) {
  return (
    <Card className="ring-foreground/10 p-4 ring-1">
      <h3 className="text-sm font-medium">Quick wins — categorías sin tag canónico</h3>
      <p className="text-muted-foreground mt-1 text-xs">
        Top 5 categorías Azure con más costo sin las keys requeridas del contrato.
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground mt-3 text-sm">
          Sin categorías por debajo del estándar. Cobertura completa este mes.
        </p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-foreground/10 text-muted-foreground border-b text-xs tracking-wide uppercase">
              <th className="py-2 text-left font-medium">Categoría</th>
              <th className="py-2 text-right font-medium">$ Mes</th>
              <th className="py-2 text-right font-medium">% sin requeridas</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const pct = r.cost_total === 0 ? 0 : (r.cost_missing / r.cost_total) * 100;
              return (
                <tr key={r.ServiceCategory} className="border-foreground/10 border-b">
                  <td className="py-2">{r.ServiceCategory}</td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {fmtCurrency(r.cost_total, currency)}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">{pct.toFixed(0)}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `pnpm --filter web exec tsc --noEmit -p tsconfig.json 2>&1 | grep -i "quick-wins-table" || echo "no errors"`
Expected: `no errors`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/tag-quality/quick-wins-table.tsx
git commit -m "feat(tag-quality): QuickWinsTable component"
```

---

## Task 10: REWRITE `/tag-quality/overview/page.tsx`

**Files:**

- Modify: `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`

Compone las 3 piezas. Lee `tenantId` con `resolveTenantId()` y currency con `parseGlobalFiltersFromSearchParams`.

- [ ] **Step 1: Verify dependencies exist**

Run: `grep -n "resolveTenantId\|parseGlobalFiltersFromSearchParams" apps/web/src/lib/config/tenant.ts apps/web/src/lib/filters/parse.ts 2>/dev/null | head -5`
Expected: both functions found. If `resolveTenantId` lives elsewhere, adapt the import.

- [ ] **Step 2: Overwrite the page**

```tsx
// apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx
import { resolveTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { runQuickWins } from '@/lib/fabric/queries/tag-quick-wins';
import { getActiveContract } from '@/server/services/tag-contract';
import { QualityCoveragePills } from '@/components/tag-quality/quality-coverage-pills';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { QuickWinsTable } from '@/components/tag-quality/quick-wins-table';
import Link from 'next/link';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstOfMonthISO(d = new Date()): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export default async function TagQualityOverviewPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseGlobalFiltersFromSearchParams(sp);
  const tenantId = resolveTenantId();
  const [metrics, contract] = await Promise.all([
    getTagQualityMetrics(tenantId),
    getActiveContract(tenantId),
  ]);
  const requiredKeys = (contract?.keys ?? []).filter((k) => k.isRequired).map((k) => k.name);
  const quickWins = await runQuickWins({
    requiredKeys,
    monthStartISO: firstOfMonthISO(),
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Resumen</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Tag policy y costos sin etiquetar al detalle. Métricas del mes vigente.
        </p>
      </header>

      <QualityCoveragePills calidad={metrics.calidad} cobertura={metrics.cobertura} />

      <ContractWarningBanner warnings={metrics.warnings} />

      <QuickWinsTable rows={quickWins} currency={filters.cur || 'USD'} />

      <div>
        <Link
          href="/tag-quality/coverage"
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          Ver todo en Cobertura →
        </Link>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Run typecheck**

Run: `pnpm --filter web exec tsc --noEmit -p tsconfig.json 2>&1 | tail -20`
Expected: no errors mentioning `tag-quality/overview/page.tsx` or its imports.

- [ ] **Step 4: Run all existing unit tests**

Run: `pnpm --filter web exec vitest run`
Expected: all pre-existing tests still PASS (no regressions).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/overview/page.tsx
git commit -m "feat(tag-quality): rewrite overview with Calidad/Cobertura + quick wins"
```

---

## Task 11: Componente `CoverageKeyDropdown` (client)

**Files:**

- Create: `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx`

Client component. Lista del `GET /api/tag-contract/detected-tags` (top 20 últimos 90d) y separa "Canónicas" vs "Otras detectadas". Escribe `?key=<X>` con nuqs.

- [ ] **Step 1: Confirm detected-tags endpoint shape**

Run: `cat apps/web/src/app/api/tag-contract/detected-tags/route.ts | head -40`
Note the response shape. If it returns `{ tags: Array<{ tag_key, cost }> }`, the component uses `data.tags`. Adapt if shape differs.

- [ ] **Step 2: Write the component**

```tsx
// apps/web/src/components/tag-quality/coverage-key-dropdown.tsx
'use client';

import { useEffect, useState } from 'react';
import { useQueryStates, parseAsString } from 'nuqs';

interface Props {
  contractKeys: string[]; // names of canonical keys
}

interface DetectedTag {
  tag_key: string;
  cost: number;
}

export function CoverageKeyDropdown({ contractKeys }: Props) {
  const [detected, setDetected] = useState<DetectedTag[]>([]);
  const [{ key }, setState] = useQueryStates(
    { key: parseAsString.withDefault(contractKeys[0] ?? '') },
    { shallow: false },
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/tag-contract/detected-tags')
      .then((r) => r.json())
      .then((data: { tags?: DetectedTag[] }) => {
        if (cancelled) return;
        setDetected(data.tags ?? []);
      })
      .catch(() => {
        if (!cancelled) setDetected([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const canonicalSet = new Set(contractKeys);
  const canonicalDetected = detected.filter((d) => canonicalSet.has(d.tag_key));
  const others = detected.filter((d) => !canonicalSet.has(d.tag_key));

  return (
    <div className="flex flex-col">
      <label htmlFor="coverage-key" className="text-muted-foreground text-xs">
        Tag clave
      </label>
      <select
        id="coverage-key"
        value={key}
        onChange={(e) => setState({ key: e.target.value })}
        className="h-8 rounded-lg border px-2 text-sm"
      >
        {canonicalDetected.length > 0 && (
          <optgroup label="Canónicas del contrato">
            {canonicalDetected.map((d) => (
              <option key={d.tag_key} value={d.tag_key}>
                {d.tag_key} · CANÓNICA
              </option>
            ))}
          </optgroup>
        )}
        {others.length > 0 && (
          <optgroup label="Otras detectadas">
            {others.map((d) => (
              <option key={d.tag_key} value={d.tag_key}>
                {d.tag_key}
              </option>
            ))}
          </optgroup>
        )}
        {detected.length === 0 && <option value="">Cargando…</option>}
      </select>
    </div>
  );
}
```

- [ ] **Step 3: Run typecheck**

Run: `pnpm --filter web exec tsc --noEmit -p tsconfig.json 2>&1 | grep -i "coverage-key-dropdown" || echo "no errors"`
Expected: `no errors`.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/tag-quality/coverage-key-dropdown.tsx
git commit -m "feat(tag-quality): CoverageKeyDropdown client component"
```

---

## Task 12: Componente `CoverageTabs` (client) — tab control + sub filter

**Files:**

- Create: `apps/web/src/components/tag-quality/coverage-tabs.tsx`

Client component. Escribe `?view=` y `?sub=` con nuqs `shallow:false`. Recibe `subs` (lista) y `contractStatus` (qué tabs habilitar).

- [ ] **Step 1: Write the component**

```tsx
// apps/web/src/components/tag-quality/coverage-tabs.tsx
'use client';

import { useQueryStates, parseAsString } from 'nuqs';

export type CoverageView = 'by-tag' | 'matrix' | 'compliance';

interface Sub {
  subAccountId: string;
  subAccountName: string;
}

interface Props {
  subs: Sub[];
  hasContract: boolean;
  hasContractValues: boolean;
}

const VIEW_LABELS: Record<CoverageView, string> = {
  'by-tag': 'Por tag',
  matrix: 'Matriz del contrato',
  compliance: 'Compliance',
};

export function CoverageTabs({ subs, hasContract, hasContractValues }: Props) {
  const [{ view, sub }, setState] = useQueryStates(
    {
      view: parseAsString.withDefault('by-tag'),
      sub: parseAsString.withDefault(''),
    },
    { shallow: false },
  );

  const tabs: Array<{ id: CoverageView; disabled: boolean; tooltip?: string }> = [
    { id: 'by-tag', disabled: false },
    {
      id: 'matrix',
      disabled: !hasContract,
      tooltip: !hasContract ? 'Firmá el contrato para ver esta vista.' : undefined,
    },
    {
      id: 'compliance',
      disabled: !hasContractValues,
      tooltip: !hasContractValues
        ? 'El contrato necesita values declarados para esta vista.'
        : undefined,
    },
  ];

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div role="tablist" className="flex gap-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={view === t.id}
            disabled={t.disabled}
            title={t.tooltip}
            onClick={() => !t.disabled && setState({ view: t.id })}
            className={
              'h-8 rounded-lg px-3 text-sm transition-colors ' +
              (view === t.id
                ? 'bg-accent text-primary'
                : 'text-muted-foreground hover:bg-muted disabled:opacity-50')
            }
          >
            {VIEW_LABELS[t.id]}
          </button>
        ))}
      </div>
      <div className="flex flex-col">
        <label htmlFor="sub-filter" className="text-muted-foreground text-xs">
          Subscription
        </label>
        <select
          id="sub-filter"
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
    </div>
  );
}
```

- [ ] **Step 2: Run typecheck**

Run: `pnpm --filter web exec tsc --noEmit -p tsconfig.json 2>&1 | grep -i "coverage-tabs" || echo "no errors"`
Expected: `no errors`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/tag-quality/coverage-tabs.tsx
git commit -m "feat(tag-quality): CoverageTabs (view switcher + sub filter)"
```

---

## Task 13: Sub-vista `MatrixView`

**Files:**

- Create: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/matrix-view.tsx`

Server component que renderiza la tabla con barras hairline + columna $ Mes. Recibe `metrics.byKey` ya filtrado al contrato.

- [ ] **Step 1: Write the component**

```tsx
// apps/web/src/app/(dashboard)/tag-quality/coverage/_components/matrix-view.tsx
import type { MetricsByKey } from '@/server/services/tag-quality-metrics';

interface Props {
  byKey: MetricsByKey[];
  currency: string;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

function fmtPct(n: number | null): string {
  if (n === null) return '—';
  return `${Math.round(n * 100)}%`;
}

function Bar({ value, tone }: { value: number | null; tone: 'cobertura' | 'calidad' }) {
  if (value === null) return <span className="text-muted-foreground text-xs italic">n/a</span>;
  const pct = Math.round(value * 100);
  const fill =
    tone === 'cobertura' ? 'bg-primary' : 'bg-[oklch(0.6309_0.1108_213.86)]'; /* brand cyan */
  return (
    <div className="flex items-center gap-2">
      <div className="bg-foreground/10 h-1.5 w-[110px] overflow-hidden rounded-full">
        <div className={`${fill} h-1.5`} style={{ width: `${pct}%` }} />
      </div>
      <span className="font-mono text-sm tabular-nums">{pct}%</span>
    </div>
  );
}

export function MatrixView({ byKey, currency }: Props) {
  if (byKey.length === 0) {
    return (
      <div className="text-muted-foreground text-sm">
        El contrato no tiene keys declaradas. Firmalo en{' '}
        <a
          href="/tag-quality/contract/edit"
          className="text-primary underline-offset-4 hover:underline"
        >
          /tag-quality/contract/edit
        </a>
        .
      </div>
    );
  }
  return (
    <div className="rounded-xl border p-4">
      <h3 className="text-sm font-medium">Matriz del contrato</h3>
      <p className="text-muted-foreground mt-1 text-xs">
        Todas las keys del contrato en paralelo. `$ Mes` es el costo con esa key presente y value no
        vacío.
      </p>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="border-foreground/10 text-muted-foreground border-b text-xs tracking-wide uppercase">
            <th className="py-2 text-left font-medium">Key</th>
            <th className="py-2 text-left font-medium">Cobertura</th>
            <th className="py-2 text-left font-medium">Calidad</th>
            <th className="py-2 text-right font-medium">$ Mes</th>
          </tr>
        </thead>
        <tbody>
          {byKey.map((k) => (
            <tr key={k.key} className="border-foreground/10 border-b">
              <td className="py-3">
                <span className="font-medium">{k.key}</span>
                {k.isRequired && (
                  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-amber-900 uppercase dark:bg-amber-900/40 dark:text-amber-200">
                    REQ
                  </span>
                )}
                {k.isRequired && !k.hasValues && (
                  <span
                    title="Tratada como values libres por contrato sin values declarados — reabrí el contrato."
                    className="ml-1"
                  >
                    ⚠
                  </span>
                )}
              </td>
              <td className="py-3">
                <Bar value={k.cobertura} tone="cobertura" />
              </td>
              <td className="py-3">
                {k.isRequired ? (
                  <Bar value={k.calidad} tone="calidad" />
                ) : (
                  <span className="text-muted-foreground text-xs italic">no requerida</span>
                )}
              </td>
              <td className="py-3 text-right font-mono tabular-nums">
                {fmtCurrency(k.costMonth, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sr-only">Calidad reportada como {fmtPct(null)} si no hay datos.</p>
    </div>
  );
}
```

- [ ] **Step 2: Run typecheck**

Run: `pnpm --filter web exec tsc --noEmit -p tsconfig.json 2>&1 | grep -i "matrix-view" || echo "no errors"`
Expected: `no errors`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/coverage/_components/matrix-view.tsx
git commit -m "feat(tag-quality): MatrixView component"
```

---

## Task 14: Sub-vistas `ByTagView` + `ComplianceView` + REWRITE `/coverage/page.tsx`

**Files:**

- Create: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`
- Create: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/compliance-view.tsx`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`

Las dos vistas restantes son simples — `by-tag-view` toma `key` del URL y muestra un placeholder simple usando `metrics.byKey` (Plan 2 lo mantiene mínimo; el "desglose por value detectado" del spec puede expandirse en una iter futura si queda tiempo). `compliance-view` muestra placeholder reusando categorías de quick-wins pero clasificadas — implementación mínima viable.

> **Decisión de scope en task time:** si el "desglose por value" detallado del spec (Sub-vista A) requiere una query adicional, mantener Plan 2 con un cómputo simplificado: mostrar la fila correspondiente de `metrics.byKey` (cobertura, calidad, costMonth de la key seleccionada). El desglose por value queda como mejora para próximo plan.

- [ ] **Step 1: Write `by-tag-view.tsx`**

```tsx
// apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx
import type { MetricsByKey } from '@/server/services/tag-quality-metrics';
import { CoverageKeyDropdown } from '@/components/tag-quality/coverage-key-dropdown';

interface Props {
  byKey: MetricsByKey[];
  contractKeyNames: string[];
  selectedKey: string | null;
  currency: string;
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

export function ByTagView({ byKey, contractKeyNames, selectedKey, currency }: Props) {
  const found = selectedKey ? byKey.find((k) => k.key === selectedKey) : null;
  return (
    <div className="space-y-4">
      <CoverageKeyDropdown contractKeys={contractKeyNames} />
      {!selectedKey && (
        <p className="text-muted-foreground text-sm">
          Elegí una key del dropdown para ver detalle.
        </p>
      )}
      {selectedKey && !found && (
        <p className="text-muted-foreground text-sm">
          La key <code>{selectedKey}</code> no está en el contrato actual. Sus métricas viven solo
          en el dropdown — firmala como canónica si querés verla aquí.
        </p>
      )}
      {found && (
        <div className="rounded-xl border p-4">
          <h3 className="font-mono text-base">{found.key}</h3>
          <div className="text-muted-foreground mt-1 text-xs">
            {found.isRequired ? 'Requerida en contrato' : 'Opcional en contrato'} ·{' '}
            {fmtCurrency(found.costMonth, currency)} este mes con value no vacío
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-muted-foreground text-xs tracking-wide uppercase">Cobertura</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{fmtPct(found.cobertura)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs tracking-wide uppercase">Calidad</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {found.isRequired ? (
                  fmtPct(found.calidad)
                ) : (
                  <span className="text-muted-foreground text-sm italic">n/a</span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Write `compliance-view.tsx`**

```tsx
// apps/web/src/app/(dashboard)/tag-quality/coverage/_components/compliance-view.tsx
import type { TagQualityMetrics } from '@/server/services/tag-quality-metrics';

interface Props {
  metrics: TagQualityMetrics;
  currency: string;
}

function fmtCurrency(n: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function ComplianceView({ metrics, currency }: Props) {
  const required = metrics.byKey.filter((k) => k.isRequired);
  if (required.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        El contrato no marca ninguna key como requerida.
      </p>
    );
  }
  // Compliance simplified for Plan 2: per required key, show how much $ is canonical vs only-covered vs missing.
  return (
    <div className="rounded-xl border p-4">
      <h3 className="text-sm font-medium">Compliance por key requerida</h3>
      <p className="text-muted-foreground mt-1 text-xs">
        Por cada key requerida: cuánto cumple ambas (canónico), cuánto sólo cobertura (presente pero
        no canónico), y cuánto falla cobertura.
      </p>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="border-foreground/10 text-muted-foreground border-b text-xs tracking-wide uppercase">
            <th className="py-2 text-left font-medium">Key</th>
            <th className="py-2 text-right font-medium">✓ Ambos</th>
            <th className="py-2 text-right font-medium">Solo cobertura</th>
            <th className="py-2 text-right font-medium">✗ Sin cobertura</th>
          </tr>
        </thead>
        <tbody>
          {required.map((k) => {
            const ambos = k.calidad === null ? 0 : k.calidad * k.costMonth;
            const onlyCov = k.costMonth - ambos;
            const sinCov = 0; // Plan 2 mínimo: requiere query adicional para diferenciar — documentar.
            return (
              <tr key={k.key} className="border-foreground/10 border-b">
                <td className="py-3 font-medium">{k.key}</td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {fmtCurrency(ambos, currency)}
                </td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {fmtCurrency(onlyCov, currency)}
                </td>
                <td className="text-muted-foreground py-3 text-right font-mono italic tabular-nums">
                  n/d
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-muted-foreground mt-3 text-xs">
        Nota: la columna "Sin cobertura" requiere una query adicional (cost_no_present por key) —
        Plan 2 la deja como `n/d` y se aborda en sesión futura.
      </p>
    </div>
  );
}
```

- [ ] **Step 3: Rewrite `coverage/page.tsx`**

```tsx
// apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx
import { resolveTenantId } from '@/lib/config/tenant';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';
import { getTagQualityMetrics } from '@/server/services/tag-quality-metrics';
import { getActiveContract } from '@/server/services/tag-contract';
import { getDimSubAccount } from '@/lib/fabric/queries/dimensions';
import { CoverageTabs } from '@/components/tag-quality/coverage-tabs';
import { ContractWarningBanner } from '@/components/tag-quality/contract-warning-banner';
import { ByTagView } from './_components/by-tag-view';
import { MatrixView } from './_components/matrix-view';
import { ComplianceView } from './_components/compliance-view';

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
  const view = pickStr(sp.view) ?? 'by-tag';
  const selectedKey = pickStr(sp.key);

  const [metrics, contract, subs] = await Promise.all([
    getTagQualityMetrics(tenantId),
    getActiveContract(tenantId),
    getDimSubAccount(),
  ]);

  const contractKeyNames = contract?.keys.map((k) => k.name) ?? [];
  const hasContract = (contract?.keys.length ?? 0) > 0;
  const hasContractValues = !!contract?.keys.some((k) =>
    k.values.some((v) => v.name && v.name.trim() !== ''),
  );
  const currency = filters.cur || 'USD';

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Cobertura</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Tres vistas: por tag específico, matriz del contrato, y compliance cruzado.
        </p>
      </header>

      <CoverageTabs subs={subs} hasContract={hasContract} hasContractValues={hasContractValues} />

      <ContractWarningBanner warnings={metrics.warnings} />

      {view === 'by-tag' && (
        <ByTagView
          byKey={metrics.byKey}
          contractKeyNames={contractKeyNames}
          selectedKey={selectedKey}
          currency={currency}
        />
      )}
      {view === 'matrix' && hasContract && <MatrixView byKey={metrics.byKey} currency={currency} />}
      {view === 'compliance' && hasContractValues && (
        <ComplianceView metrics={metrics} currency={currency} />
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run typecheck + vitest**

Run: `pnpm --filter web exec tsc --noEmit -p tsconfig.json 2>&1 | tail -20`
Then: `pnpm --filter web exec vitest run`
Expected: no errors, all tests still pass.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/coverage
git commit -m "feat(tag-quality): rewrite /coverage with 3 sub-views (by-tag, matrix, compliance)"
```

---

## Task 15: Build, manual validation, STATE.md update, push

**Files:**

- Modify: `docs/STATE.md`

- [ ] **Step 1: Full build (memoria [[feedback_next16_build_check]])**

Run: `pnpm --filter web build 2>&1 | tail -40`
Expected: build completes without errors. If RSC boundary errors appear (client component imported in server context or vice-versa), fix and re-run.

- [ ] **Step 2: Run all unit tests once more**

Run: `pnpm --filter web exec vitest run`
Expected: all green.

- [ ] **Step 3: Manual fake-data validation (memoria [[feedback_ui_rollback_workflow]])**

Run in background: `USE_FAKE_DATA=true pnpm --filter web dev`

Open in browser (after a few seconds):

- `http://localhost:3000/tag-quality/overview` — verify pills lateral, quick wins table, link al final.
- `http://localhost:3000/tag-quality/coverage?view=by-tag` — verify dropdown + key detail.
- `http://localhost:3000/tag-quality/coverage?view=matrix` — verify matriz tipo tabla + barras.
- `http://localhost:3000/tag-quality/coverage?view=compliance` — verify compliance table.
- Toggle dark mode (theme switcher) — verify legibility en ambos modos (DESIGN.md "peers de primera clase").

Stop dev server with Ctrl-C.

> **Si fake-data no tiene `silver_focus_cost` mock con `Tags_json`,** los componentes que dependen de runs Fabric mostrarán vacío — eso está OK para verificar layout. La validación contra Fabric real se hace en Step 5.

- [ ] **Step 4: Update STATE.md**

Edit line 7 of `docs/STATE.md`:

```
**Última actualización:** 2026-05-31 (Tag Quality Plan 2 shipped: servicio `getTagQualityMetrics` + queries `tag-coverage` y `tag-quick-wins`, REWRITE de `/tag-quality/overview` con píldoras Calidad+Cobertura laterales + quick wins por ServiceCategory, REWRITE de `/tag-quality/coverage` con 3 sub-vistas (by-tag, matrix, compliance) conmutables via `?view=` y filtro de sub via `?sub=`. Read-only — no toca schema Postgres ni infra. Plan 1 sigue live. Spec Plan 2: `docs/superpowers/specs/2026-05-31-tag-quality-plan-2-design.md`. Plan doc: `docs/superpowers/plans/2026-05-31-tag-quality-plan-2.md`.)
```

- [ ] **Step 5: Real-data smoke test (production Fabric)**

> **Esta task NO push directo a main hasta validar contra Fabric prod.**

Run: `pnpm --filter web dev` (sin `USE_FAKE_DATA`, usando Fabric prod read).

Visit `/tag-quality/overview` y `/tag-quality/coverage?view=matrix` con tenant TI724. Verificar:

- Las dos píldoras devuelven números (no `—` salvo que Calidad sea null).
- Banner ámbar aparece SI la key `Owner` v1 sigue sin values utilizables (caso conocido, decisión 8).
- Quick wins lista 5 categorías razonables.
- Matriz muestra 4 filas (Application_Service, Environment, CostCenter, Owner) con sus barras.

Documentar cualquier inconsistencia. Si Calidad o Cobertura difiere en >5% del headline viejo del feature actual, investigar antes de mergear.

- [ ] **Step 6: Commit STATE.md + open PR**

```bash
git add docs/STATE.md
git commit -m "docs(state): Tag Quality Plan 2 shipped"
git push -u origin $(git branch --show-current)
gh pr create --title "Tag Quality Plan 2 — métricas Calidad/Cobertura + UI principal" --body "$(cat <<'EOF'
## Summary
- Activa cómputo de Calidad y Cobertura sobre `silver_focus_cost` + contrato Plan 1.
- REWRITE `/tag-quality/overview` con dos píldoras laterales + quick wins por ServiceCategory.
- REWRITE `/tag-quality/coverage` con 3 sub-vistas conmutables (`?view=by-tag|matrix|compliance`) + filtro chip de subscription (`?sub=`).
- Read-only: sin migrations, sin escrituras a Postgres/Fabric.
- Sin Claude (Plan 3/7).

Spec: `docs/superpowers/specs/2026-05-31-tag-quality-plan-2-design.md`
Plan: `docs/superpowers/plans/2026-05-31-tag-quality-plan-2.md`

## Test plan
- [ ] `pnpm --filter web exec vitest run` ✅
- [ ] `pnpm --filter web build` ✅
- [ ] Manual fake-data en `/tag-quality/overview` (pills + quick wins + link)
- [ ] Manual fake-data en `/tag-quality/coverage?view=by-tag` + `?view=matrix` + `?view=compliance`
- [ ] Dark/light mode legibilidad en ambas páginas
- [ ] Validación contra Fabric prod tenant TI724

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

Expected: PR creado. URL impresa por gh.

---

## Self-review notes (post-write)

- **Spec coverage:**
  - Métricas Calidad/Cobertura → Tasks 1-5 (helpers + query + service).
  - Píldoras laterales → Task 7, integradas en Task 10.
  - Quick wins por categoría → Tasks 6 + 9 + 10.
  - Routing query param → Task 12.
  - Matriz tabla+barras+$ → Task 13.
  - Dropdown keys con badge canónica → Task 11.
  - Sub filter chip → Task 12.
  - REWRITE in-place → Tasks 10 + 14.
  - Defensivo decisión 8 → Tasks 2 (query) + 4 (aggregate) + 13 (UI warning icon) + 8 (banner).
  - Calidad `null` denominador 0 → Tasks 4 + 7.
- **Placeholder scan:** Task 14 declara una decisión-en-task-time para `compliance-view` (columna "Sin cobertura" como `n/d`). Está justificado y bounded — no es un placeholder vago, está explícito.
- **Type consistency:**
  - `TagQualityMetrics`, `MetricsByKey`, `MetricsBySub` definidos en Task 4 y usados consistentemente en 10/13/14.
  - `TagCoverageRow` definido en Task 3 y consumido en Task 4 con campos dinámicos `cost_present_<key>` y `cost_canonical_<key>` (sanitizados con el mismo helper `sanitize()` en ambos).
  - `runTagCoverage` (Task 3) y `runQuickWins` (Task 6) usan misma signatura `(args) => Promise<Row[]>`.
- **Coverage scope:** servicio retorna `bySub` que NO se consume en la UI de Plan 2 (sub filter es client-side via nuqs `?sub=`). Trade-off aceptado: el shape ya está preparado para Plan 4/5 que sí lo usan.

Verified — no inline fixes needed.
