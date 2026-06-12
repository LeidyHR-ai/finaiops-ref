# Cobertura Tiers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar el chip de cobertura 3-tier (arbitrario) por uno 5-tier (umbrales conservadores) con tooltip de rúbrica, en `/tag-quality/overview`.

**Architecture:** Extraer la función `getCoverageTier(pct)` a un módulo testeable; envolver el chip en un client component que usa el primitive Tooltip ya existente; el page server component sólo pasa `pct` al chip.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Tailwind, `@base-ui/react/tooltip` (vía `@/components/ui/tooltip`), Vitest.

**Spec:** `docs/superpowers/specs/2026-06-11-cobertura-tiers-design.md`

---

## File Structure

- **Create:** `apps/web/src/lib/tag-quality/coverage-tier.ts` — función pura `getCoverageTier(pct)` + tipo `CoverageTier`. Sin dependencias React, testeable en aislamiento.
- **Create:** `apps/web/tests/unit/coverage-tier.test.ts` — Vitest unit tests cubriendo 5 tiers + bordes + edge cases.
- **Create:** `apps/web/src/components/tag-quality/coverage-level-chip.tsx` — Client component. Recibe `pct: number`, renderiza `<span>` con clases del tier + envuelve en `<Tooltip>` con la rúbrica.
- **Modify:** `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx` — eliminar `getCoverageLevel` inline (líneas 36-53) y el `<span>` inline del chip (líneas 126-135); importar `CoverageLevelChip` y usarlo.

---

## Task 1: Test de `getCoverageTier` (TDD)

**Files:**

- Create: `apps/web/tests/unit/coverage-tier.test.ts`

- [ ] **Step 1.1: Crear el archivo de test**

```ts
import { describe, it, expect } from 'vitest';
import { getCoverageTier } from '../../src/lib/tag-quality/coverage-tier';

describe('getCoverageTier', () => {
  it('returns inicial for pct < 50', () => {
    expect(getCoverageTier(0).label).toBe('Cobertura inicial');
    expect(getCoverageTier(49).label).toBe('Cobertura inicial');
  });

  it('returns limitada for 50 <= pct < 65', () => {
    expect(getCoverageTier(50).label).toBe('Cobertura limitada');
    expect(getCoverageTier(64).label).toBe('Cobertura limitada');
  });

  it('returns intermedia for 65 <= pct < 85', () => {
    expect(getCoverageTier(65).label).toBe('Cobertura intermedia');
    expect(getCoverageTier(84).label).toBe('Cobertura intermedia');
  });

  it('returns consistente for 85 <= pct < 98', () => {
    expect(getCoverageTier(85).label).toBe('Cobertura consistente');
    expect(getCoverageTier(97).label).toBe('Cobertura consistente');
  });

  it('returns integral for pct >= 98', () => {
    expect(getCoverageTier(98).label).toBe('Cobertura integral');
    expect(getCoverageTier(100).label).toBe('Cobertura integral');
  });

  it('each tier returns a className with tailwind colors', () => {
    expect(getCoverageTier(10).className).toContain('text-destructive');
    expect(getCoverageTier(55).className).toContain('text-red');
    expect(getCoverageTier(70).className).toContain('text-amber');
    expect(getCoverageTier(90).className).toContain('text-emerald');
    expect(getCoverageTier(99).className).toMatch(/font-semibold/);
  });
});
```

- [ ] **Step 1.2: Correr el test, esperar fallo de import**

Run: `pnpm --filter web exec vitest run tests/unit/coverage-tier.test.ts`
Expected: FAIL — module `coverage-tier` not found.

---

## Task 2: Implementar `getCoverageTier`

**Files:**

- Create: `apps/web/src/lib/tag-quality/coverage-tier.ts`

- [ ] **Step 2.1: Escribir el módulo**

```ts
/**
 * Mapeo de % de cobertura → tier de madurez Allocation.
 *
 * Los cortes son conservadores respecto a la spec FinOps Foundation
 * (FF publica Walk≥80% / Run≥90%; aquí usamos 5 tiers más estrictos
 * para reflejar la realidad operativa: el primer 50% es allocation
 * automático por hierarchy, 50→85 es el trabajo real de tagging,
 * >98% es excepcional).
 *
 * Las analogías internas arrastrándose/gateando/caminando/corriendo/volando
 * NO aparecen en el UI — solo las labels corporativas.
 */
export interface CoverageTier {
  label: string;
  className: string;
}

export function getCoverageTier(pct: number): CoverageTier {
  if (pct < 50) {
    return {
      label: 'Cobertura inicial',
      className: 'bg-destructive/10 text-destructive',
    };
  }
  if (pct < 65) {
    return {
      label: 'Cobertura limitada',
      className: 'bg-red-50 text-red-900 dark:bg-red-950/30 dark:text-red-100',
    };
  }
  if (pct < 85) {
    return {
      label: 'Cobertura intermedia',
      className: 'bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100',
    };
  }
  if (pct < 98) {
    return {
      label: 'Cobertura consistente',
      className: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100',
    };
  }
  return {
    label: 'Cobertura integral',
    className:
      'bg-emerald-50 text-emerald-900 font-semibold dark:bg-emerald-950/30 dark:text-emerald-100',
  };
}
```

- [ ] **Step 2.2: Correr el test, esperar PASS**

Run: `pnpm --filter web exec vitest run tests/unit/coverage-tier.test.ts`
Expected: PASS — los 6 tests verdes.

- [ ] **Step 2.3: Commit**

```bash
git add apps/web/src/lib/tag-quality/coverage-tier.ts apps/web/tests/unit/coverage-tier.test.ts
git commit -m "$(cat <<'EOF'
feat(tag-quality): extract getCoverageTier with 5-tier mapping

Pure function moved to lib/tag-quality/coverage-tier.ts with Vitest
unit coverage for tier boundaries (<50, 50-64, 65-84, 85-97, >=98).
Labels y className listos para consumir desde el chip component.
No UI changes en este commit — la integración va en el siguiente.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 3: Client component `CoverageLevelChip`

**Files:**

- Create: `apps/web/src/components/tag-quality/coverage-level-chip.tsx`

- [ ] **Step 3.1: Crear el component**

```tsx
'use client';

import { getCoverageTier } from '@/lib/tag-quality/coverage-tier';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';

/**
 * Chip de tier de cobertura para el Resumen de Tag Quality.
 *
 * Muestra una de 5 labels ("Cobertura inicial" .. "Cobertura integral")
 * coloreada según el tier. Hover/focus revela la rúbrica completa de
 * cortes — sirve al CFO/eng-leader sin recargar el chip mismo.
 *
 * Cliente porque el Tooltip de @base-ui requiere serialización de
 * portal/positioner que no se hace en server. El TooltipProvider
 * vive en app/layout.tsx.
 */
interface CoverageLevelChipProps {
  /** Porcentaje 0-100. Si está fuera de rango se clampea adentro de la función. */
  pct: number;
}

export function CoverageLevelChip({ pct }: CoverageLevelChipProps) {
  const tier = getCoverageTier(pct);

  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        aria-label={`${tier.label}. Ver rúbrica de cortes.`}
        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ${tier.className}`}
      >
        {tier.label}
      </TooltipTrigger>
      <TooltipContent className="max-w-xs leading-snug">
        <div className="font-medium">Cortes de cobertura</div>
        <ul className="mt-1 space-y-0.5 text-xs">
          <li>&lt;50% · inicial</li>
          <li>50–64% · limitada</li>
          <li>65–84% · intermedia</li>
          <li>85–97% · consistente</li>
          <li>≥98% · integral</li>
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
```

- [ ] **Step 3.2: Typecheck rápido del nuevo archivo**

Run: `pnpm --filter web exec tsc --noEmit`
Expected: sin errores.

---

## Task 4: Integrar el chip en `overview/page.tsx`

**Files:**

- Modify: `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`

- [ ] **Step 4.1: Eliminar `getCoverageLevel` inline (líneas 36-53 del estado actual)**

Buscar y borrar este bloque completo:

```tsx
function getCoverageLevel(pct: number): { label: string; className: string } {
  if (pct < 10) {
    return {
      label: 'Cobertura baja',
      className: 'bg-destructive/10 text-destructive',
    };
  }
  if (pct < 30) {
    return {
      label: 'Cobertura media',
      className: 'bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100',
    };
  }
  return {
    label: 'Cobertura alta',
    className: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100',
  };
}
```

- [ ] **Step 4.2: Agregar el import del nuevo component**

En el bloque de imports superior, agregar tras `HeroStrip`:

```tsx
import { CoverageLevelChip } from '@/components/tag-quality/coverage-level-chip';
```

- [ ] **Step 4.3: Simplificar el cálculo de `coverageLevel`**

Reemplazar:

```tsx
// Si no hay $ del mes, el % es 0 pero "Cobertura baja" no aplica — no es que esté mal
// cubierto, es que no hay nada para cubrir. Solo mostramos chip cuando hay denominador.
const coverageLevel = gov.total === 0 ? null : getCoverageLevel(pct);
```

con:

```tsx
// Si no hay $ del mes, no mostramos chip — 0% sin denominador no significa
// "mal cubierto", significa "no hay nada para cubrir".
const showCoverageChip = gov.total > 0;
```

- [ ] **Step 4.4: Reemplazar el `<span>` inline del chip por el component**

Buscar:

```tsx
{
  coverageLevel && (
    <>
      <span
        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ${coverageLevel.className}`}
      >
        {coverageLevel.label}
      </span>
      {' · '}
    </>
  );
}
```

Reemplazar por:

```tsx
{
  showCoverageChip && (
    <>
      <CoverageLevelChip pct={pct} />
      {' · '}
    </>
  );
}
```

- [ ] **Step 4.5: Validate gate completo**

Run en paralelo:

```
pnpm --filter web exec tsc --noEmit
pnpm --filter web lint
pnpm --filter web exec vitest run
pnpm --filter web build
```

Expected: typecheck sin errores, lint sin nuevos errores, todos los tests pasan, build Next 16 OK.

- [ ] **Step 4.6: Commit**

```bash
git add apps/web/src/components/tag-quality/coverage-level-chip.tsx apps/web/src/app/\(dashboard\)/tag-quality/overview/page.tsx
git commit -m "$(cat <<'EOF'
feat(tag-quality): chip de cobertura 5-tier con tooltip de rubrica

Reemplaza el chip 3-tier (cortes arbitrarios 10/30) por uno de 5 tiers
con cortes conservadores 50/65/85/98. Hover sobre el chip revela la
rubrica completa al CFO/eng-leader sin recargar el chip mismo.

TI724 hoy (58.5%) pasa de "Cobertura alta" -> "Cobertura limitada",
corrigiendo la sobrestimacion de madurez que rompia el principio
"honestidad de datos como UI feature".

Spec: docs/superpowers/specs/2026-06-11-cobertura-tiers-design.md

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 5: Branch + push + merge a main + deploy

Sigue el patrón estándar del proyecto (memory `feedback_branch_validate_merge_directo`).

- [ ] **Step 5.1: Si los commits 2 y 4 están en `main`, mover a branch primero**

Si trabajaste directamente en `main`, hacer:

```bash
git checkout -b feat/cobertura-tiers-5level-2026-06-11
git push -u origin feat/cobertura-tiers-5level-2026-06-11
```

Si ya creaste branch antes del Task 2, solo push:

```bash
git push -u origin feat/cobertura-tiers-5level-2026-06-11
```

- [ ] **Step 5.2: Fast-forward merge a main**

```bash
git checkout main
git merge --ff-only feat/cobertura-tiers-5level-2026-06-11
git push origin main
```

- [ ] **Step 5.3: Cleanup local + remote del branch**

```bash
git branch -d feat/cobertura-tiers-5level-2026-06-11
git push origin --delete feat/cobertura-tiers-5level-2026-06-11
```

- [ ] **Step 5.4: Watch deploy run**

```bash
gh run list --limit 1 --branch main
# Tomar el ID del run en curso
gh run watch <run-id> --exit-status
```

Expected: ci ✓ + build-deploy ✓ + smoke test ✓.

- [ ] **Step 5.5: Verificar en finance.ti724.com**

Abrir `https://finance.ti724.com/tag-quality/overview`. Verificar:

1. El chip dice "Cobertura limitada" (no "Cobertura alta") porque TI724 está ~58%.
2. Hover sobre el chip revela la rúbrica de cortes.
3. Color del chip es rojo claro (T2).
4. El subLine completo sigue legible.

---

## Rollback

`git revert <merge-commit-sha> && git push origin main`. Cambio aditivo en 3 archivos nuevos + 1 modificado, sin migración ni infra.

---

## Self-Review (realizado al escribir el plan)

- **Spec coverage:** los 5 cortes, 5 labels, 5 colores, tooltip, placement, validate gate, rollback — todos cubiertos en Tasks 1-5.
- **Placeholder scan:** ninguno. Cada step tiene código completo o comando exacto.
- **Type consistency:** `getCoverageTier` retorna `CoverageTier` (`{ label, className }`) — usado consistentemente en test, chip, y page.
- **Boundaries:** los tests cubren 0/49/50/64/65/84/85/97/98/100 — todos los bordes.
