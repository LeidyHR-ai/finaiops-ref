# Tag Quality → Analítica de Tags · Plan 2.7 (Cleanup UI) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor mecánico de UI: renombrar el feature a "Analítica de Tags", borrar 4 sub-páginas legacy, consolidar deuda chica (TAG_KEY_SAFE_RE duplicado x4, variable `covered` unused, dropdown ↔ defaultExplorerKey sync, tests timezone-flaky skipeados). Sin features nuevas, sin Anthropic, sin cambios de DB.

**Architecture:** Cambios cosméticos visibles + un helper compartido nuevo en `apps/web/src/lib/tag-quality/tag-key-safe.ts`. Eliminaciones de archivos enteros (4 carpetas de rutas legacy + 1 componente). Fixes localizados de TS dead code y un test de timezone. Spec maestro y STATE.md acompañan con notas — no se renombra archivo del spec ni identificadores de código (`tag-quality`, `TagQuality*`, ruta `/tag-quality`).

**Tech Stack:** Next.js 16 (App Router, RSC), pnpm workspaces (`apps/web`), Vitest unit tests, Drizzle (ya en DB, NO se toca), Container Apps (CD auto deploy on merge to `main`).

---

## File Structure

**Crear:**

- `apps/web/src/lib/tag-quality/tag-key-safe.ts` — helper compartido con `TAG_KEY_SAFE_RE` y `assertTagKeySafe()`. Exporta también `sanitize()` (que hoy vive en `tag-coverage.ts`) para que todos los call-sites usen una sola copia.
- `apps/web/tests/unit/tag-key-safe.test.ts` — vitest del helper compartido.

**Modificar:**

- `apps/web/src/components/layout/sidebar.tsx:22` — cambiar label `'Calidad de tags'` → `'Analítica de Tags'`.
- `apps/web/src/app/(dashboard)/tag-quality/layout.tsx` — borrar 4 tabs legacy (consistency, alignment, trends, plan-ai), cambiar H1 a "Analítica de Tags".
- `apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx:15` — texto user-visible: "Tag Quality" → "Analítica de Tags".
- `apps/web/src/lib/tag-quality/contract-md.ts:11` — heading del markdown descargable: "Contrato de Tag Quality" → "Contrato de Analítica de Tags".
- `apps/web/src/lib/fabric/queries/tag-coverage.ts` — importar `TAG_KEY_SAFE_RE`, `assertTagKeySafe`, `sanitize` desde el helper compartido; borrar las copias locales (líneas 132, 138 + función `sanitize` en 104).
- `apps/web/src/lib/fabric/queries/tag-json.ts:5,8` — idem.
- `apps/web/src/lib/fabric/queries/tags.ts:36,38` — idem.
- `apps/web/src/server/services/explorer.ts:127,129` — idem.
- `apps/web/src/server/services/tag-quality-metrics.ts:73` — borrar `const covered = Number(r.cost_covered) || 0;` (dead code post Plan 2.6).
- `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx` — aceptar prop `defaultSelected?: string` y usarla en `parseAsString.withDefault(defaultSelected ?? contractKeys[0] ?? '')`.
- `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` — pasar `metrics.defaultExplorerKey ?? undefined` como `defaultSelected` al `<CoverageKeyDropdown>`.
- `apps/web/tests/unit/parse-global-filters.test.ts` — un-skip los 2 tests, reemplazar el cómputo manual con `firstOfMonth()` del producto.
- `docs/STATE.md` — actualizar fila de Features ("Tag Quality (N sub-páginas)" → "Analítica de Tags (Resumen + Cobertura + Contrato)").
- `docs/superpowers/specs/2026-05-30-tag-quality-design.md` — nota en el header: feature renombrado a "Analítica de Tags" en UI (ruta y código siguen `tag-quality`).

**Eliminar:**

- `apps/web/src/app/(dashboard)/tag-quality/consistency/` (carpeta completa).
- `apps/web/src/app/(dashboard)/tag-quality/alignment/` (carpeta completa).
- `apps/web/src/app/(dashboard)/tag-quality/trends/` (carpeta completa).
- `apps/web/src/app/(dashboard)/tag-quality/plan-ai/` (carpeta completa).
- `apps/web/src/components/tag-quality/tag-quality-controls.tsx`.
- Tests asociados a esas páginas si existen (verificar en Task 4).

---

## Pre-flight (no son tareas — checklist antes de arrancar)

Ya verificado al escribir el plan:

- `git status` clean en `main`, último commit `acf7081` (brief de Plan 2.7).
- 4 carpetas legacy existen (`alignment/`, `consistency/`, `trends/`, `plan-ai/`).
- `TAG_KEY_SAFE_RE` confirmado en 4 archivos. Una copia (`tag-coverage.ts:132`) usa `_\-` (escape redundante), las otras usan `_-`. Funcionalmente iguales.
- `covered` confirmado unused en `tag-quality-metrics.ts:73`.
- 2 `it.skip` confirmados en `parse-global-filters.test.ts` (líneas 11, 52) con TODO inline.
- `firstOfMonth()` vive en `@/lib/util/sql-dates`.
- Sidebar dice hoy "Calidad de tags" (NO "Tag Quality") — el brief lo cita como ejemplo, el cambio sigue: a "Analítica de Tags".

---

## Task 1: Helper compartido `tag-key-safe.ts` (TDD)

**Files:**

- Create: `apps/web/src/lib/tag-quality/tag-key-safe.ts`
- Create: `apps/web/tests/unit/tag-key-safe.test.ts`

- [ ] **Step 1: Write the failing test**

Crear `apps/web/tests/unit/tag-key-safe.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { TAG_KEY_SAFE_RE, assertTagKeySafe, sanitize } from '@/lib/tag-quality/tag-key-safe';

describe('TAG_KEY_SAFE_RE', () => {
  it.each([['Owner'], ['owner_team'], ['cost-center'], ['Application_Service'], ['a1B2_c-3']])(
    'accepts %s',
    (key) => {
      expect(TAG_KEY_SAFE_RE.test(key)).toBe(true);
    },
  );

  it.each([
    [''],
    ['owner.team'],
    ['owner team'],
    ['owner:team'],
    ['owner/team'],
    ["o'wner"],
    ['owner;DROP TABLE'],
  ])('rejects %s', (key) => {
    expect(TAG_KEY_SAFE_RE.test(key)).toBe(false);
  });
});

describe('assertTagKeySafe', () => {
  it('returns void for safe keys', () => {
    expect(() => assertTagKeySafe('Owner')).not.toThrow();
  });

  it('throws Error with the key embedded for unsafe keys', () => {
    expect(() => assertTagKeySafe('owner.team')).toThrow(/owner\.team/);
  });
});

describe('sanitize', () => {
  it('replaces unsafe chars with underscore', () => {
    expect(sanitize('Owner')).toBe('Owner');
    expect(sanitize('cost-center')).toBe('cost-center');
    expect(sanitize('owner team')).toBe('owner_team');
    expect(sanitize('owner.team')).toBe('owner_team');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web vitest run tests/unit/tag-key-safe.test.ts`
Expected: FAIL with "Cannot find module '@/lib/tag-quality/tag-key-safe'".

- [ ] **Step 3: Write minimal implementation**

Crear `apps/web/src/lib/tag-quality/tag-key-safe.ts`:

```typescript
/**
 * Allow-list para nombres de tag-key que vamos a interpolar en SQL/columnas.
 * Único punto de verdad — antes vivía duplicado en 4 archivos.
 */
export const TAG_KEY_SAFE_RE = /^[A-Za-z0-9_-]+$/;

export function assertTagKeySafe(key: string): void {
  if (!TAG_KEY_SAFE_RE.test(key)) {
    throw new Error(`Unsafe tag key for SQL interpolation: ${key}`);
  }
}

/**
 * Convierte un tag-key en un identificador safe para usar como alias de columna
 * SQL o sufijo de variable. Reemplaza cualquier char no-allow-listed con `_`.
 */
export function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_-]/g, '_');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web vitest run tests/unit/tag-key-safe.test.ts`
Expected: PASS (todos los `it` verdes).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/tag-quality/tag-key-safe.ts apps/web/tests/unit/tag-key-safe.test.ts
git commit -m "feat(tag-quality): shared tag-key-safe helper (Plan 2.7)"
```

---

## Task 2: Migrar 4 call-sites al helper compartido

**Files:**

- Modify: `apps/web/src/lib/fabric/queries/tag-coverage.ts`
- Modify: `apps/web/src/lib/fabric/queries/tag-json.ts`
- Modify: `apps/web/src/lib/fabric/queries/tags.ts`
- Modify: `apps/web/src/server/services/explorer.ts`

- [ ] **Step 1: Cambiar `tag-coverage.ts`**

Esta es la copia con dependientes (otros archivos importan `sanitize` de acá). Hay que:

1. Borrar la const local `TAG_KEY_SAFE_RE` en la línea ~132 y la función `sanitize` en la línea ~104.
2. Importar todo del helper.
3. Re-exportar `sanitize` para no romper imports externos.

Editar el archivo:

- Agregar al top (junto a los demás imports):
  ```typescript
  import { TAG_KEY_SAFE_RE, assertTagKeySafe, sanitize } from '@/lib/tag-quality/tag-key-safe';
  export { sanitize };
  ```
- Borrar `export function sanitize(name: string): string { ... }` (la definición local).
- Borrar `const TAG_KEY_SAFE_RE = /^[A-Za-z0-9_\-]+$/;`.
- Reemplazar el bloque `if (!TAG_KEY_SAFE_RE.test(args.keyName)) { throw new Error(...) }` por `assertTagKeySafe(args.keyName);`.

- [ ] **Step 2: Cambiar `tag-json.ts`**

Reemplazar en el head del archivo (~líneas 5-8):

ANTES:

```typescript
const TAG_KEY_SAFE_RE = /^[A-Za-z0-9_-]+$/;

function assertSafeKey(key: string): void {
  if (!TAG_KEY_SAFE_RE.test(key)) {
    throw new Error(`...`);
  }
}
```

(o equivalente según el código actual — leer antes de tocar).

DESPUÉS:

```typescript
import { assertTagKeySafe } from '@/lib/tag-quality/tag-key-safe';
```

Y reemplazar todas las llamadas a la función local por `assertTagKeySafe()`. Eliminar la const y la función locales.

- [ ] **Step 3: Cambiar `tags.ts`**

Mismo patrón que `tag-json.ts`: importar `assertTagKeySafe` del helper, borrar la const local en línea 36 y reemplazar las llamadas al check (línea 38).

- [ ] **Step 4: Cambiar `explorer.ts`**

Mismo patrón: importar `assertTagKeySafe`, borrar la const local en línea 127, reemplazar la llamada al check en línea 129.

- [ ] **Step 5: Verificar que no quedan copias locales**

Run: `grep -rn "TAG_KEY_SAFE_RE" apps/web/src --include="*.ts"`
Expected: solo aparece en `apps/web/src/lib/tag-quality/tag-key-safe.ts` (la definición) y en tests si los hay.

- [ ] **Step 6: Typecheck + vitest unit**

Run: `pnpm --filter web typecheck`
Expected: PASS.

Run: `pnpm --filter web vitest run`
Expected: PASS (mismo set de tests verdes que antes + el nuevo de Task 1).

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/lib/fabric/queries/tag-coverage.ts \
        apps/web/src/lib/fabric/queries/tag-json.ts \
        apps/web/src/lib/fabric/queries/tags.ts \
        apps/web/src/server/services/explorer.ts
git commit -m "refactor(tag-quality): consume shared tag-key-safe helper in 4 call-sites (Plan 2.7)"
```

---

## Task 3: Borrar `covered` dead code

**Files:**

- Modify: `apps/web/src/server/services/tag-quality-metrics.ts:73`

- [ ] **Step 1: Verificar que `covered` no se usa**

Run: `grep -n "\bcovered\b" apps/web/src/server/services/tag-quality-metrics.ts`
Expected: solo aparece en la declaración línea 73 (`const covered = Number(r.cost_covered) || 0;`). No hay otros `covered` referenciados después en el cuerpo.

Si aparece en otro lado dentro del archivo, ABORTAR y pedirle al usuario que confirme. No borrar a ciegas.

- [ ] **Step 2: Borrar la línea**

Editar `apps/web/src/server/services/tag-quality-metrics.ts:73`. Eliminar la línea:

```typescript
const covered = Number(r.cost_covered) || 0;
```

(Dejar `const total = Number(r.cost_total) || 0;` arriba intacta — esa sí se usa.)

- [ ] **Step 3: Typecheck + vitest**

Run: `pnpm --filter web typecheck && pnpm --filter web vitest run`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/server/services/tag-quality-metrics.ts
git commit -m "chore(tag-quality): drop unused 'covered' local var (Plan 2.7)"
```

---

## Task 4: Borrar 4 sub-páginas legacy + componente legacy

**Files:**

- Delete: `apps/web/src/app/(dashboard)/tag-quality/consistency/` (recursive)
- Delete: `apps/web/src/app/(dashboard)/tag-quality/alignment/` (recursive)
- Delete: `apps/web/src/app/(dashboard)/tag-quality/trends/` (recursive)
- Delete: `apps/web/src/app/(dashboard)/tag-quality/plan-ai/` (recursive)
- Delete: `apps/web/src/components/tag-quality/tag-quality-controls.tsx`

- [ ] **Step 1: Verificar referencias entrantes a las 4 sub-rutas y al componente**

Run:

```bash
grep -rn "tag-quality/consistency\|tag-quality/alignment\|tag-quality/trends\|tag-quality/plan-ai\|tag-quality-controls" \
  apps/web/src docs --include="*.ts" --include="*.tsx" --include="*.md" 2>&1
```

Expected: las únicas referencias deberían estar dentro de las propias carpetas que vamos a borrar, en `tag-quality/layout.tsx` (el array `tabs` — eliminamos esos 4 en Task 5), y posiblemente en docs/spec viejo.

Si hay imports activos a `<TagQualityControls />` fuera de las 4 carpetas, ABORTAR y reportar.

- [ ] **Step 2: Borrar las 4 carpetas + el componente**

```bash
rm -rf apps/web/src/app/\(dashboard\)/tag-quality/consistency \
       apps/web/src/app/\(dashboard\)/tag-quality/alignment \
       apps/web/src/app/\(dashboard\)/tag-quality/trends \
       apps/web/src/app/\(dashboard\)/tag-quality/plan-ai \
       apps/web/src/components/tag-quality/tag-quality-controls.tsx
```

- [ ] **Step 3: Buscar tests asociados huérfanos**

Run:

```bash
grep -rn "consistency-page\|alignment-page\|trends-page\|plan-ai-page\|TagQualityControls\|tag-quality-controls" \
  apps/web/tests apps/web/src --include="*.ts" --include="*.tsx" 2>&1
```

Expected: 0 resultados. Si aparece algún test, borrarlo (`rm apps/web/tests/...`) y consignar en el commit.

- [ ] **Step 4: Build + typecheck**

Run: `pnpm --filter web typecheck`
Expected: PASS (puede fallar si el layout aún referencia las rutas borradas — eso lo arreglamos en Task 5, así que si falla por eso seguimos).

Si typecheck falla solo por imports a las carpetas borradas dentro del layout, DEJAR PASAR — Task 5 lo limpia inmediatamente.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web/src/app/\(dashboard\)/tag-quality apps/web/src/components/tag-quality
git commit -m "chore(tag-quality): drop 4 legacy sub-pages + controls component (Plan 2.7)"
```

---

## Task 5: Renombrar UI a "Analítica de Tags" + limpiar tabs muertos

**Files:**

- Modify: `apps/web/src/components/layout/sidebar.tsx:22`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/layout.tsx`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx:15`
- Modify: `apps/web/src/lib/tag-quality/contract-md.ts:11`

- [ ] **Step 1: Sidebar label**

Editar `apps/web/src/components/layout/sidebar.tsx`. Cambiar:

```typescript
  { href: '/tag-quality/overview', label: 'Calidad de tags', icon: Tags, prefix: '/tag-quality' },
```

por:

```typescript
  { href: '/tag-quality/overview', label: 'Analítica de Tags', icon: Tags, prefix: '/tag-quality' },
```

- [ ] **Step 2: Layout interno (H1 + tabs)**

Reemplazar el contenido completo de `apps/web/src/app/(dashboard)/tag-quality/layout.tsx`:

```typescript
import Link from 'next/link';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { SubFilterBar } from '@/components/tag-quality/sub-filter-bar';

const tabs = [
  { href: '/tag-quality/overview', label: 'Resumen' },
  { href: '/tag-quality/coverage', label: 'Cobertura' },
  { href: '/tag-quality/contract', label: 'Contrato' },
];

export default async function TagQualityLayout({ children }: { children: React.ReactNode }) {
  const rawSubs = await listSubAccounts();
  const subs = rawSubs.map((r) => ({
    subAccountId: r.sub_account_id,
    subAccountName: r.sub_account_name,
  }));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Analítica de Tags</h1>
      <div className="flex items-end justify-between gap-4 border-b">
        <nav className="flex gap-1">
          {tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="hover:bg-accent rounded-t-md px-4 py-2 text-sm"
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="pb-2">
          <SubFilterBar subs={subs} />
        </div>
      </div>
      {children}
    </div>
  );
}
```

- [ ] **Step 3: Contract page texto**

Editar `apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx:15`. Cambiar el texto "contrato de Tag Quality firmado" → "contrato de Analítica de Tags firmado".

(Leer el archivo primero para preservar la estructura JSX exacta — solo cambia el string visible.)

- [ ] **Step 4: Heading del markdown descargable**

Editar `apps/web/src/lib/tag-quality/contract-md.ts:11`. Cambiar:

```typescript
lines.push(`# Contrato de Tag Quality — Tenant ${contract.tenantId}`);
```

por:

```typescript
lines.push(`# Contrato de Analítica de Tags — Tenant ${contract.tenantId}`);
```

- [ ] **Step 5: Verificar que no quedan labels "Tag Quality" visibles**

Run:

```bash
grep -rn "Tag Quality\|Calidad de tags" apps/web/src --include="*.tsx" --include="*.ts" 2>&1
```

Expected: solo aparece en comentarios de código o nombres de tipos/módulos (NO en strings JSX visibles ni en H1/labels). Si aparece en algún `>...<` JSX o en un `label:`, cambiar también.

- [ ] **Step 6: Typecheck + build**

Run: `pnpm --filter web typecheck && pnpm --filter web build`
Expected: PASS. El `build` es importante acá (lección [[feedback_next16_build_check]]) — RSC + label changes pueden mostrar errors que vitest no atrapa.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/components/layout/sidebar.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/layout.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/contract/page.tsx \
        apps/web/src/lib/tag-quality/contract-md.ts
git commit -m "feat(tag-quality): rename UI to 'Analítica de Tags' + drop 4 dead tabs (Plan 2.7)"
```

---

## Task 6: Fix `CoverageKeyDropdown` ↔ `defaultExplorerKey` sync

**Files:**

- Modify: `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`

- [ ] **Step 1: Re-leer `coverage/page.tsx` para confirmar dónde se monta el dropdown**

Run: `grep -n "CoverageKeyDropdown" apps/web/src/app/\(dashboard\)/tag-quality/coverage/page.tsx`
Expected: una línea de import + una línea de uso JSX.

Leer el bloque alrededor del uso para entender qué props se pasan hoy y dónde está disponible `metrics.defaultExplorerKey`.

- [ ] **Step 2: Aceptar prop `defaultSelected` en el dropdown**

Editar `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx`. Cambiar:

```typescript
interface Props {
  contractKeys: string[]; // names of canonical keys in active contract
}

export function CoverageKeyDropdown({ contractKeys }: Props) {
  const [detected, setDetected] = useState<DetectedTag[]>([]);
  const [{ key }, setState] = useQueryStates(
    { key: parseAsString.withDefault(contractKeys[0] ?? '') },
    { shallow: false },
  );
```

por:

```typescript
interface Props {
  contractKeys: string[];
  /**
   * Key a usar como default cuando NO viene `?key=` en la URL.
   * El server-side resuelve `metrics.defaultExplorerKey` (top costo) cuando
   * no hay contrato, y el dropdown debe arrancar mostrándola — sin esto
   * caería a `contractKeys[0]` y la card visible no coincidiría.
   */
  defaultSelected?: string;
}

export function CoverageKeyDropdown({ contractKeys, defaultSelected }: Props) {
  const [detected, setDetected] = useState<DetectedTag[]>([]);
  const initial = defaultSelected ?? contractKeys[0] ?? '';
  const [{ key }, setState] = useQueryStates(
    { key: parseAsString.withDefault(initial) },
    { shallow: false },
  );
```

- [ ] **Step 3: Pasar `defaultSelected` desde la página**

Editar `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`. Cambiar el uso del dropdown para incluir la nueva prop. El cambio JSX será del tipo:

ANTES:

```tsx
<CoverageKeyDropdown contractKeys={contractKeyNames} />
```

DESPUÉS:

```tsx
<CoverageKeyDropdown
  contractKeys={contractKeyNames}
  defaultSelected={metrics.defaultExplorerKey ?? undefined}
/>
```

(Si la variable se llama distinto en el código actual — `tagMetrics`, `m`, etc. — usar el nombre real al editar. Leer el contexto primero.)

- [ ] **Step 4: Typecheck + build**

Run: `pnpm --filter web typecheck && pnpm --filter web build`
Expected: PASS.

- [ ] **Step 5: Smoke check del comportamiento**

(Verificación lógica, no requiere browser para esta task — se hace en Task 9.)

El nuevo flujo es: sin `?key=` en URL, `useQueryStates` devuelve `defaultSelected ?? contractKeys[0] ?? ''`. Esto debería coincidir con el server-side `selectedKey = urlKey ?? metrics.defaultExplorerKey ?? contractKeyNames[0]`.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/tag-quality/coverage-key-dropdown.tsx \
        apps/web/src/app/\(dashboard\)/tag-quality/coverage/page.tsx
git commit -m "fix(tag-quality): sync coverage dropdown initial value with defaultExplorerKey (Plan 2.7)"
```

---

## Task 7: Un-skip tests timezone-flaky en `parse-global-filters`

**Files:**

- Modify: `apps/web/tests/unit/parse-global-filters.test.ts`

- [ ] **Step 1: Importar `firstOfMonth` del producto**

Agregar al top del archivo:

```typescript
import { firstOfMonth } from '@/lib/util/sql-dates';
```

- [ ] **Step 2: Reemplazar el test "current_month defaults"**

Cambiar el bloque (líneas ~6-34):

```typescript
  // TODO: timezone-flaky — compara `now.getUTCMonth()+1` contra `firstOfMonth()` que
  // ... (comentario)
  it.skip('materializes current_month defaults when no from/to params (to=ayer tenant tz)', () => {
    ...
    const expectedFrom = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
    ...
  });
```

por:

```typescript
it('materializes current_month defaults when no from/to params (to=ayer tenant tz)', () => {
  const f = parseGlobalFiltersFromSearchParams({});
  expect(f.subs).toEqual([]);
  expect(f.cur).toBe('USD');
  // `from` = primer día del mes en TZ del tenant — el mismo helper que usa el producto,
  // así el test no se rompe el último día del mes cuando UTC y Bogotá divergen.
  const expectedFrom = firstOfMonth().toISOString().slice(0, 10);
  expect(f.from?.toISOString().slice(0, 10)).toBe(expectedFrom);
  // `to` = ayer en hora del tenant (America/Bogota por default), 00:00 UTC.
  const now = new Date();
  const bogotaParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const yyyy = Number(bogotaParts.find((p) => p.type === 'year')!.value);
  const mm = Number(bogotaParts.find((p) => p.type === 'month')!.value);
  const dd = Number(bogotaParts.find((p) => p.type === 'day')!.value);
  const expectedTo = new Date(Date.UTC(yyyy, mm - 1, dd - 1)).toISOString().slice(0, 10);
  expect(f.to?.toISOString().slice(0, 10)).toBe(expectedTo);
});
```

- [ ] **Step 3: Reemplazar el test "current_month fallback"**

Cambiar el bloque (líneas ~50-62):

```typescript
  // TODO: timezone-flaky — mismo bug que el de current_month defaults...
  it.skip('falls back to current_month defaults when from/to are unparseable', () => {
    ...
    const expectedFrom = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
    ...
  });
```

por:

```typescript
it('falls back to current_month defaults when from/to are unparseable', () => {
  const f = parseGlobalFiltersFromSearchParams({
    from: 'garbage',
    to: 'not-a-date',
  });
  const expectedFrom = firstOfMonth().toISOString().slice(0, 10);
  expect(f.from?.toISOString().slice(0, 10)).toBe(expectedFrom);
  expect(f.to).toBeInstanceOf(Date);
});
```

- [ ] **Step 4: Run los 2 tests específicos**

Run: `pnpm --filter web vitest run tests/unit/parse-global-filters.test.ts`
Expected: PASS (todos verdes, incluidos los 2 que estaban `.skip`).

- [ ] **Step 5: Commit**

```bash
git add apps/web/tests/unit/parse-global-filters.test.ts
git commit -m "test(filters): un-skip timezone tests using product firstOfMonth (Plan 2.7)"
```

---

## Task 8: Docs — STATE.md + spec maestro + memoria viva

**Files:**

- Modify: `docs/STATE.md`
- Modify: `docs/superpowers/specs/2026-05-30-tag-quality-design.md`
- Update memory: `project_tag_quality_plan1_live_state` (al final del worktree — antes de cerrar)

- [ ] **Step 1: STATE.md**

Leer `docs/STATE.md`. Buscar la fila de la tabla de Features que menciona "Tag Quality" (Plan 2.6 actualizó esto el 2026-06-01 — verificar wording exacto). Cambiar el nombre del feature a "Analítica de Tags" y la cuenta de sub-páginas a "3 sub-páginas + flujo de contrato" (Resumen + Cobertura + Contrato — Contrato cuenta como una entrada de tabla más allá de los sub-flujos `/edit` y `/sub-overrides`).

Si STATE.md menciona explícitamente alguna de las 4 sub-páginas borradas (consistency / alignment / trends / plan-ai), quitar esas menciones también.

NO inferir contenido que no se vea en el archivo — leerlo primero (memoria [[feedback_no_inferences_in_state]]).

- [ ] **Step 2: Spec maestro — nota en el header**

Editar `docs/superpowers/specs/2026-05-30-tag-quality-design.md`. Agregar al inicio (después del título principal, antes del Status), un párrafo:

```markdown
> **Nota de renombrado (Plan 2.7, 2026-05-31):** el feature se llama **"Analítica de Tags"** en la UI desde el deploy de Plan 2.7. El archivo del spec, la ruta `/tag-quality`, los identificadores de código (`TagQuality*`, `tag-quality-metrics.ts`, etc.) y los nombres de tablas Postgres (`tag_contracts`, `tag_validation_rules`, …) NO se renombraron — el cambio es solo cosmético. Esta nota queda para que futuras sesiones no se confundan con la divergencia label vs código.
```

- [ ] **Step 3: Memoria viva — actualizar al final**

Esta sub-task se hace en Task 9 (post-merge), no acá. Acá solo dejar pendiente en mente.

- [ ] **Step 4: Commit**

```bash
git add docs/STATE.md docs/superpowers/specs/2026-05-30-tag-quality-design.md
git commit -m "docs(tag-quality): mark UI rename to 'Analítica de Tags' in STATE + spec (Plan 2.7)"
```

---

## Task 9: Verificación final + PR + merge + post-merge

**Files:** (sin cambios de código — gate de salida)

- [ ] **Step 1: Build full + typecheck + lint + tests**

Run en serie:

```bash
pnpm --filter web typecheck
pnpm --filter web lint
pnpm --filter web vitest run
pnpm --filter web build
```

Expected: TODO PASS. Especial atención al `build` ([[feedback_next16_build_check]]) — RSC errors no aparecen en typecheck/vitest.

Si algo falla:

- Si es un import roto a alguna de las 4 sub-páginas borradas → arreglar.
- Si es un test que ya estaba flaky por otra razón → reportar al usuario, NO unskippear más cosas.

- [ ] **Step 2: Smoke local opcional (si el usuario lo pide)**

Sin staging, hacerlo en dev local: `pnpm --filter web dev`, abrir `http://localhost:3000`, navegar a:

- Sidebar muestra "Analítica de Tags" (no "Calidad de tags").
- `/tag-quality/overview` → H1 "Analítica de Tags", pills Calidad ("Próximamente") + Cobertura.
- `/tag-quality/coverage` → dropdown arranca con `defaultExplorerKey` si no hay `?key=`.
- `/tag-quality/consistency` → 404 (carpeta borrada).
- `/tag-quality/contract` → texto "Analítica de Tags".

Si el usuario no pide smoke, saltar a Step 3.

- [ ] **Step 3: Crear PR**

Run:

```bash
git push -u origin HEAD
```

Después:

```bash
gh pr create --title "Tag Quality Plan 2.7 — Cleanup UI ('Analítica de Tags' + deuda chica)" --body "$(cat <<'EOF'
## Summary

- Renombra el feature **"Calidad de tags" → "Analítica de Tags"** en sidebar, H1, contract page y markdown descargable. Ruta `/tag-quality`, identificadores de código y nombres de tablas no se tocan (solo cosmético).
- Elimina 4 sub-páginas legacy (`consistency`, `alignment`, `trends`, `plan-ai`) + el componente `tag-quality-controls` que nadie consume post-Plan 2.6.
- Consolida `TAG_KEY_SAFE_RE` (antes duplicado en 4 archivos) + `sanitize()` en un solo helper `apps/web/src/lib/tag-quality/tag-key-safe.ts`, con tests unitarios.
- Elimina la variable `covered` (dead code post-Plan 2.6 en `tag-quality-metrics.ts`).
- Sincroniza el dropdown de `/coverage` con `defaultExplorerKey` del server-side (antes desincronizado: el server-side resolvía la key correcta pero el `<select>` mostraba otra).
- Un-skip de 2 tests timezone-flaky de `parse-global-filters.test.ts` usando el helper `firstOfMonth()` del producto en vez de cálculo UTC manual.
- Actualiza STATE.md y nota en el spec maestro.

## Test plan

- [ ] `pnpm --filter web typecheck`
- [ ] `pnpm --filter web vitest run` (incluye nuevo `tag-key-safe.test.ts` + 2 tests previamente skipeados de `parse-global-filters`)
- [ ] `pnpm --filter web build`
- [ ] Sidebar y H1 muestran "Analítica de Tags"
- [ ] Las 4 rutas borradas dan 404
- [ ] Tabs internos del feature: solo Resumen + Cobertura + Contrato
- [ ] Markdown descargable del contrato empieza con "Contrato de Analítica de Tags — Tenant …"

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

- [ ] **Step 4: Esperar CI verde y mergear**

Watch: `gh pr checks --watch` (foreground) o esperar notificación.

Mergear con squash una vez verde:

```bash
gh pr merge --squash --delete-branch
```

- [ ] **Step 5: Verificar deploy post-merge**

Pull main + verificar que el deploy de Container Apps avanzó. El alias `finance.ti724.com` debería servir el rename después del rollout (~5 min).

- [ ] **Step 6: Cleanup worktree**

Run el comando que sugiera `ExitWorktree` para cerrar el worktree limpio.

- [ ] **Step 7: Actualizar memoria viva `project_tag_quality_plan1_live_state`**

Editar `/Users/juanperez/.claude/projects/-Users-juanperez-FinAiOps/memory/project_tag_quality_plan1_live_state.md`:

1. Header line: agregar `Plan 2.7` a la lista de plans live, con commit SHA del squash.
2. Sección "Sub-páginas live": quitar las 4 borradas si están listadas; mantener overview, coverage, contract, contract/edit, contract/sub-overrides.
3. Sección "Deuda pendiente": eliminar los 4 items que cerró Plan 2.7 (TAG_KEY_SAFE_RE, `covered` unused, dropdown sync, tests timezone). Dejar el resto (Drizzle bookkeeping, E2E CI, contrato TI724 v1 bug). Agregar deuda nueva si surgió.
4. Sección "Plan 2.7 entrypoint": actualizar para apuntar a Plan 2.8 (Calidad-key — dispersión ortográfica).
5. Top: renombrar mención visible a "Analítica de Tags (ruta `/tag-quality`)" para alinear con realidad post-deploy.

NO inferir — usar lo que realmente quedó (memoria [[feedback_no_inferences_in_state]]).

---

## Self-Review

**Spec coverage:**

- ✅ Renombre UI (Task 5) — sidebar, layout H1, contract page text, markdown heading
- ✅ Eliminar 4 sub-páginas (Task 4) + componente legacy (Task 4)
- ✅ Deuda: `TAG_KEY_SAFE_RE` x4 (Tasks 1-2), `covered` unused (Task 3), dropdown sync (Task 6), tests timezone (Task 7)
- ✅ Docs: STATE.md + spec (Task 8), memoria viva (Task 9 Step 7)
- ✅ Mantener ruta `/tag-quality` (NO se borra el segmento, solo el label visible)
- ✅ Pill Calidad sigue como "Próximamente" (no se toca — pertenece a Plan 2.8)

**Placeholder scan:** sin "TBD", sin "implement later", sin "appropriate error handling". Cada step tiene comando exacto o código exacto.

**Type consistency:** `defaultSelected?: string` aparece en Task 6 Step 2 (definición) y Step 3 (uso). `firstOfMonth()` viene del path real verificado (`@/lib/util/sql-dates`). `TAG_KEY_SAFE_RE`, `assertTagKeySafe`, `sanitize` definidos en Task 1, consumidos en Task 2.

**Riesgo principal:** Task 5 cambia el shape del layout interno — si algún Link sigue apuntando a las rutas borradas desde otro lugar del repo, romper. Task 4 Step 1 ya lo verifica con `grep`, pero hay que actuar sobre el resultado.

---

## Execution notes (para sub-agentes)

- TDD donde aplica (Task 1 — helper compartido con tests).
- Refactor mecánico donde no aplica TDD (Tasks 2-6 — deletions, renames, syncs). Gate: `typecheck + lint + vitest + build` después de cada bloque.
- NO tocar Calidad ni Anthropic — fuera de scope.
- NO tocar DB, NO correr `pnpm db:migrate` (memoria [[feedback_drizzle_kit_migrate_silent_fail]]).
- Commits chicos, uno por Task (es la convención del repo según `git log` reciente — un squash al final via GitHub PR merge).
- Lección [[feedback_worktree_baseref_local_commits_lost]]: este plan ya está en `main` post-commit `acf7081`. Antes de `EnterWorktree`, garantizar que `acf7081` está pusheado a origin. (Verificación: `git log --oneline origin/main..HEAD` debe estar vacío.)
