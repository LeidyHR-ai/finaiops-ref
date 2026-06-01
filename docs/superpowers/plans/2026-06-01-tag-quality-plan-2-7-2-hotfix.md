# Plan 2.7.2 — Hotfix: pill grande muestra agregado del contrato por default

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En `/tag-quality/coverage`, al entrar sin tocar nada y con contrato firmado, la pill grande muestra "Cobertura del contrato" (agregado) — no la primera key del contrato.

**Architecture:** Dos cambios coordinados en UI (sin DB, sin Anthropic): (1) extraer la resolución de `selectedKey` a un helper puro y testeado, y usarlo en `coverage/page.tsx` para que `selectedKey` quede `null` cuando hay contrato y no hay `?key=` en URL. (2) en `CoverageKeyDropdown` agregar primer ítem `Cobertura del contrato (agregado)` (value `''`) cuando hay contrato, que limpia `?key=` al elegirlo.

**Tech Stack:** Next.js 16 (App Router, RSC), nuqs v2, React 19, Vitest + Testing Library + happy-dom.

**Contexto previo (NO repetir):**

- Plan 2.7.1 (commit `a8e7b4a`) ya hizo que `ByTagView` calcule `displayedCobertura` y `displayedLabel` en función de `selectedKey`. Cuando `selectedKey === null` muestra `coberturaContrato` con label "Cobertura del contrato". Eso ya está bien y tiene 3 tests en `by-tag-view.test.tsx`. **No tocar ese componente** — el bug está aguas arriba.
- El bug está en `coverage/page.tsx:36` donde `selectedKey = urlKey ?? metrics.defaultExplorerKey ?? contractKeyNames[0] ?? null` — nunca puede ser `null` cuando hay contrato, por eso la pill nunca muestra el agregado al entrar limpio.
- El dropdown `CoverageKeyDropdown` arranca con `defaultSelected ?? contractKeys[0] ?? ''` y no tiene opción "agregado", entonces aunque el server-side enviara `null`, el dropdown UI mostraría siempre una key específica seleccionada.

---

## Task 1: Helper `resolveSelectedKey` + tests

**Files:**

- Create: `apps/web/src/lib/tag-quality/resolve-selected-key.ts`
- Test: `apps/web/tests/unit/resolve-selected-key.test.ts`

- [ ] **Step 1: Escribir el test failing**

```typescript
// apps/web/tests/unit/resolve-selected-key.test.ts
import { describe, expect, it } from 'vitest';
import { resolveSelectedKey } from '@/lib/tag-quality/resolve-selected-key';

describe('resolveSelectedKey', () => {
  it('sin urlKey + con contrato → null (mostrar agregado)', () => {
    expect(
      resolveSelectedKey({ urlKey: null, hasContract: true, defaultExplorerKey: 'Owner' }),
    ).toBeNull();
  });

  it('sin urlKey + sin contrato → defaultExplorerKey', () => {
    expect(
      resolveSelectedKey({ urlKey: null, hasContract: false, defaultExplorerKey: 'env' }),
    ).toBe('env');
  });

  it('sin urlKey + sin contrato + sin defaultExplorerKey → null', () => {
    expect(
      resolveSelectedKey({ urlKey: null, hasContract: false, defaultExplorerKey: null }),
    ).toBeNull();
  });

  it('con urlKey → urlKey (independiente de contrato)', () => {
    expect(
      resolveSelectedKey({ urlKey: 'Environment', hasContract: true, defaultExplorerKey: 'Owner' }),
    ).toBe('Environment');
    expect(
      resolveSelectedKey({ urlKey: 'env', hasContract: false, defaultExplorerKey: 'cost-center' }),
    ).toBe('env');
  });

  it('urlKey vacío string → tratado como sin selección (caso reset desde dropdown)', () => {
    expect(
      resolveSelectedKey({ urlKey: '', hasContract: true, defaultExplorerKey: 'Owner' }),
    ).toBeNull();
  });
});
```

- [ ] **Step 2: Correr test, verificar que falla**

```bash
pnpm --filter web test -- resolve-selected-key
```

Expected: FAIL con "Cannot find module '@/lib/tag-quality/resolve-selected-key'".

- [ ] **Step 3: Implementar el helper mínimo**

```typescript
// apps/web/src/lib/tag-quality/resolve-selected-key.ts

interface Args {
  urlKey: string | null;
  hasContract: boolean;
  defaultExplorerKey: string | null;
}

export function resolveSelectedKey({
  urlKey,
  hasContract,
  defaultExplorerKey,
}: Args): string | null {
  if (urlKey) return urlKey;
  if (hasContract) return null;
  return defaultExplorerKey;
}
```

- [ ] **Step 4: Correr test, verificar pass**

```bash
pnpm --filter web test -- resolve-selected-key
```

Expected: PASS (5/5).

- [ ] **Step 5: Correr la suite completa para asegurar que nada se rompe**

```bash
pnpm --filter web test
```

Expected: todos pasan (baseline post-2.7.1 = 241 passed, ahora 246).

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/lib/tag-quality/resolve-selected-key.ts apps/web/tests/unit/resolve-selected-key.test.ts
git commit -m "feat(tag-quality): helper resolveSelectedKey con tests para drill-down default"
```

---

## Task 2: Usar el helper en `coverage/page.tsx`

**Files:**

- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx:35-36`

- [ ] **Step 1: Reemplazar la lógica inline por el helper**

En `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`:

Cambiar las líneas 35-36 que dicen:

```typescript
const urlKey = pickStr(sp.key);
const selectedKey = urlKey ?? metrics.defaultExplorerKey ?? contractKeyNames[0] ?? null;
```

por:

```typescript
const urlKey = pickStr(sp.key);
const selectedKey = resolveSelectedKey({
  urlKey,
  hasContract,
  defaultExplorerKey: metrics.defaultExplorerKey,
});
```

Y agregar el import al tope del archivo, junto a los otros imports `@/lib/...`:

```typescript
import { resolveSelectedKey } from '@/lib/tag-quality/resolve-selected-key';
```

- [ ] **Step 2: Validar typecheck**

```bash
pnpm --filter web typecheck
```

Expected: 0 errores.

- [ ] **Step 3: Correr la suite**

```bash
pnpm --filter web test
```

Expected: todos pasan (246/246).

- [ ] **Step 4: Build para confirmar RSC boundary OK**

```bash
pnpm --filter web build
```

Expected: build exitoso, sin errors de "use server"/"use client" boundary.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality/coverage/page.tsx
git commit -m "fix(tag-quality): page.tsx usa resolveSelectedKey — null cuando hay contrato y no hay ?key="
```

---

## Task 3: Dropdown muestra "Cobertura del contrato (agregado)" como primer ítem cuando hay contrato

**Files:**

- Modify: `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx`

- [ ] **Step 1: Editar el dropdown**

Reemplazar el contenido completo de `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx` por:

```typescript
'use client';

import { useEffect, useState } from 'react';
import { useQueryStates, parseAsString } from 'nuqs';

interface Props {
  contractKeys: string[]; // names of canonical keys in active contract
  /**
   * Key a usar como default cuando NO hay contrato y NO viene `?key=` en URL.
   * El server-side resuelve `metrics.defaultExplorerKey` (top costo); el
   * dropdown la usa para arrancar mostrando la misma key que la card.
   * Con contrato el default del dropdown es "" (agregado del contrato).
   */
  defaultSelected?: string;
}

interface DetectedTag {
  tag_key: string;
  total_cost: number;
  values_count: number;
}

export function CoverageKeyDropdown({ contractKeys, defaultSelected }: Props) {
  const [detected, setDetected] = useState<DetectedTag[]>([]);
  const hasContract = contractKeys.length > 0;
  const initial = hasContract ? '' : (defaultSelected ?? '');
  const [{ key }, setState] = useQueryStates(
    { key: parseAsString.withDefault(initial) },
    { shallow: false },
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/tag-contract/detected-tags')
      .then((r) => r.json())
      .then((data: { detected?: DetectedTag[] }) => {
        if (cancelled) return;
        setDetected(data.detected ?? []);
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
        {hasContract && (
          <option value="">Cobertura del contrato (agregado)</option>
        )}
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
        {!hasContract && detected.length === 0 && <option value="">Cargando…</option>}
      </select>
    </div>
  );
}
```

Cambios respecto al archivo anterior:

1. `hasContract` calculado desde `contractKeys.length > 0`.
2. `initial` = `''` cuando hasContract, sino `defaultSelected ?? ''`.
3. Primera `<option value="">Cobertura del contrato (agregado)</option>` renderiza solo cuando hasContract.
4. El placeholder "Cargando…" solo aparece cuando NO hay contrato y detected aún vacío (cuando hay contrato, el agregado ya es opción real, no placeholder).

- [ ] **Step 2: Verificar comportamiento con typecheck**

```bash
pnpm --filter web typecheck
```

Expected: 0 errores.

- [ ] **Step 3: Suite completa (la lógica de pill por selectedKey null ya está cubierta en by-tag-view.test.tsx)**

```bash
pnpm --filter web test
```

Expected: todos pasan (246/246).

- [ ] **Step 4: Build**

```bash
pnpm --filter web build
```

Expected: build exitoso.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/tag-quality/coverage-key-dropdown.tsx
git commit -m "fix(tag-quality): dropdown agrega opción 'agregado del contrato' como default con contrato"
```

---

## Self-review

Antes de PR, verificar:

- [ ] `pnpm --filter web test` → 246 passed (era 241 + 5 nuevos).
- [ ] `pnpm --filter web typecheck` → 0 errores.
- [ ] `pnpm --filter web build` → success.
- [ ] `pnpm --filter web lint` → 0 warnings nuevos.
- [ ] `apps/web/src/lib/tag-quality/resolve-selected-key.ts` existe y exporta `resolveSelectedKey`.
- [ ] `coverage/page.tsx` ya NO tiene la cadena `?? metrics.defaultExplorerKey ?? contractKeyNames[0]`.
- [ ] `coverage-key-dropdown.tsx` tiene el string `'Cobertura del contrato (agregado)'`.

## Smoke test post-deploy (manual)

En `https://finance.ti724.com/tag-quality/coverage`:

1. **Entrar sin tocar nada** → pill grande dice "Cobertura del contrato" con el promedio simple (hoy con contrato Owner-sin-values muestra `—` — esto es esperado, no es regresión del hotfix).
2. **Elegir una key del dropdown (canónica u otra)** → pill cambia a "Cobertura de {key}" con su %.
3. **Elegir "Cobertura del contrato (agregado)"** (primer ítem del dropdown) → vuelve al estado 1.
