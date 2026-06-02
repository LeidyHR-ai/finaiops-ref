# Tag Quality Plan 2.7.3 — Copy corporativo (sweep voseo → neutro)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminar el voseo argentino del feature "Analítica de Tags" (`/tag-quality/*`) para que el copy quede corporativo / brief-grade (FinAiOps es producto comercial).

**Architecture:** Sweep de string literals en archivos UI (`page.tsx`, componentes client/server). NO toca lógica, DB, queries SQL, ni Anthropic. La biblia de reemplazos vive en `docs/superpowers/plans/2026-06-02-tag-quality-plan-2-7-3-copy-corporate-brief.md`. Se introduce un test guardia (`copy-no-voseo.test.ts`) que valida vía regex que los archivos UI de `tag-quality` no contengan formas de voseo conocidas — corre en `pnpm test` y bloquea regresiones futuras.

**Tech Stack:** Vitest (test guardia), Next.js 16 (archivos UI), TypeScript.

**Estilo destino:** Español neutro impersonal (Firme / Reabra / Explore / Seleccione / Empiece). Tuteo solo si queda forzado en impersonal; voseo prohibido.

**Out of scope (no tag-quality):**

- `apps/web/src/app/(auth)/sign-in/page.tsx:36` ("Iniciá sesión con tu cuenta Microsoft") — vive fuera del feature. Anotado para sweep separado.

---

## Inventario verificado (7 archivos, 13 ocurrencias)

| #   | Archivo                                                                         | Líneas  | Antes                                                                                                                                                                            | Después                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx`                    | 15      | `Tu tenant no tiene contrato de Analítica de Tags firmado. Empezá ahora para activar las métricas de Cobertura y Calidad.`                                                       | `El tenant aún no tiene un contrato de Analítica de Tags firmado. Inicie el proceso para activar las métricas de Cobertura y Calidad.`                                                              |
| 2   | `apps/web/src/app/(dashboard)/tag-quality/contract/sub-overrides/page.tsx`      | 15      | `Firmá primero un`                                                                                                                                                               | `Firme primero un`                                                                                                                                                                                  |
| 3   | `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx` | 70      | `'Elegí una key para ver su cobertura.'`                                                                                                                                         | `'Seleccione una key para ver su cobertura.'`                                                                                                                                                       |
| 4   | `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx` | 96      | `Elegí una key del dropdown para ver detalle.`                                                                                                                                   | `Seleccione una key del dropdown para ver detalle.`                                                                                                                                                 |
| 5   | `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`                    | 68      | `'Explorá la cobertura del contrato y drill-down por key.'`                                                                                                                      | `'Explore la cobertura del contrato y haga drill-down por key.'`                                                                                                                                    |
| 6   | `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`                    | 69      | `'Explorá qué porcentaje del costo tiene cada key.'`                                                                                                                             | `'Explore qué porcentaje del costo tiene cada key.'`                                                                                                                                                |
| 7   | `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`                    | 75      | `Firmá tu contrato para métricas estratégicas.`                                                                                                                                  | `Firme el contrato para habilitar métricas estratégicas.`                                                                                                                                           |
| 8   | `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`                    | 77      | `...detectada en tus datos. Esto es un proxy exploratorio.`                                                                                                                      | `...detectada en los datos del tenant. Es un proxy exploratorio.`                                                                                                                                   |
| 9   | `apps/web/src/components/tag-quality/quality-coverage-pills.tsx`                | 42      | `'Firmá tu contrato para medir Cobertura.'`                                                                                                                                      | `'Firme el contrato para medir Cobertura.'`                                                                                                                                                         |
| 10  | `apps/web/src/components/tag-quality/contract-wizard.tsx`                       | 180     | `Tags detectados en tus datos`                                                                                                                                                   | `Tags detectados en los datos del tenant`                                                                                                                                                           |
| 11  | `apps/web/src/components/tag-quality/contract-wizard.tsx`                       | 182-184 | `Estas tag keys ya aparecen en tu Fabric (últimos 90 días). Click en una para agregarla al contrato. Por default queda como "Values libres" — ajustá si querés values cerrados.` | `Estas tag keys ya aparecen en el workspace de Fabric (últimos 90 días). Haga clic en una para agregarla al contrato. Por defecto queda como "Values libres" — ajuste si requiere values cerrados.` |
| 12  | `apps/web/src/components/tag-quality/contract-wizard.tsx`                       | 190     | `No detectamos tag keys en los datos. Empezá desde cero con "+ Agregar key".`                                                                                                    | `No se detectaron tag keys en los datos. Empiece desde cero con "+ Agregar key".`                                                                                                                   |
| 13  | `apps/web/src/components/tag-quality/contract-warning-banner.tsx`               | 15      | `no tiene values declarados — reabrí el contrato para definirlos.`                                                                                                               | `no tiene values declarados — reabra el contrato para definirlos.`                                                                                                                                  |

---

### Task 1: Test guardia anti-voseo (Red)

**Files:**

- Create: `apps/web/tests/unit/copy-no-voseo.test.ts`

- [ ] **Step 1: Escribir el test guardia (falla con el estado actual)**

```ts
// apps/web/tests/unit/copy-no-voseo.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Lista de formas de voseo que NO deben aparecer en archivos UI de tag-quality.
// Brief: docs/superpowers/plans/2026-06-02-tag-quality-plan-2-7-3-copy-corporate-brief.md
const VOSEO_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bExplorá\b/g, label: 'Explorá → Explore' },
  { pattern: /\bElegí\b/g, label: 'Elegí → Seleccione/Elija' },
  { pattern: /\bFirmá\b/g, label: 'Firmá → Firme' },
  { pattern: /\bMarcá\b/g, label: 'Marcá → Marque' },
  { pattern: /\bReabrí\b/g, label: 'Reabrí → Reabra' },
  { pattern: /\bEmpezá\b/g, label: 'Empezá → Empiece' },
  { pattern: /\bAjustá\b/gi, label: 'Ajustá → Ajuste' },
  { pattern: /\bIniciá\b/g, label: 'Iniciá → Inicie' },
  { pattern: /\bAndá\b/g, label: 'Andá → Vaya / Ir a' },
  { pattern: /\bHacé\b/g, label: 'Hacé → Haga' },
  { pattern: /\bDecime\b/gi, label: 'Decime → Indique' },
  { pattern: /\bquerés\b/g, label: 'querés → requiere/necesita' },
  { pattern: /\bpodés\b/g, label: 'podés → puede' },
  { pattern: /\btenés\b/g, label: 'tenés → tiene' },
  { pattern: /\bnecesitás\b/g, label: 'necesitás → necesita' },
  { pattern: /\bSeleccioná\b/g, label: 'Seleccioná → Seleccione' },
  // Posesivos informales tu/tus: solo cuando preceden términos del producto que
  // se pueden impersonalizar. NO bloquea "tu Fabric" en docs internos; sí en UI.
  { pattern: /\btu contrato\b/gi, label: '"tu contrato" → "el contrato"' },
  { pattern: /\btu tenant\b/gi, label: '"tu tenant" → "el tenant"' },
  { pattern: /\btu Fabric\b/g, label: '"tu Fabric" → "el workspace de Fabric"' },
  { pattern: /\btus datos\b/gi, label: '"tus datos" → "los datos del tenant"' },
];

// Solo archivos UI de tag-quality (page.tsx, componentes client/server).
const UI_DIRS = ['apps/web/src/app/(dashboard)/tag-quality', 'apps/web/src/components/tag-quality'];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(tsx|ts)$/.test(entry)) out.push(full);
  }
  return out;
}

describe('copy: no voseo argentino en UI de Analítica de Tags', () => {
  const root = join(__dirname, '..', '..', '..', '..'); // repo root
  const files = UI_DIRS.flatMap((rel) => walk(join(root, rel)));

  it('los directorios UI contienen archivos a escanear', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    it(`no contiene voseo: ${file.replace(root + '/', '')}`, () => {
      const content = readFileSync(file, 'utf-8');
      const hits: string[] = [];
      for (const { pattern, label } of VOSEO_PATTERNS) {
        const matches = content.match(pattern);
        if (matches) hits.push(`${label} (${matches.length}x)`);
      }
      expect(hits, `Voseo encontrado en ${file}:\n  ${hits.join('\n  ')}`).toEqual([]);
    });
  }
});
```

- [ ] **Step 2: Correr el test y verificar que FALLA con los voseos actuales**

Run: `pnpm --filter web test copy-no-voseo`
Expected: FAIL — debe enumerar voseos en al menos 7 archivos (los del inventario). Si reporta menos, el grep del scoping perdió ocurrencias — investigar antes de seguir.

- [ ] **Step 3: Commit del test (Red)**

```bash
git add apps/web/tests/unit/copy-no-voseo.test.ts
git commit -m "test(tag-quality): guardia anti-voseo en archivos UI (Red)"
```

---

### Task 2: Aplicar los 13 reemplazos (Green)

**Files:**

- Modify: `apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx:15`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/contract/sub-overrides/page.tsx:15`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx:70,96`
- Modify: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx:68-69,75,77`
- Modify: `apps/web/src/components/tag-quality/quality-coverage-pills.tsx:42`
- Modify: `apps/web/src/components/tag-quality/contract-wizard.tsx:180,182-184,190`
- Modify: `apps/web/src/components/tag-quality/contract-warning-banner.tsx:15`

- [ ] **Step 1: contract/page.tsx — banner "sin contrato"**

```tsx
// línea 15 — reemplazar:
// Antes:
            Tu tenant no tiene contrato de Analítica de Tags firmado. Empezá ahora para activar las
            métricas de Cobertura y Calidad.
// Después:
            El tenant aún no tiene un contrato de Analítica de Tags firmado. Inicie el proceso para
            activar las métricas de Cobertura y Calidad.
```

- [ ] **Step 2: contract/sub-overrides/page.tsx — empty state**

```tsx
// línea 15 — reemplazar:
// Antes:
          Firmá primero un{' '}
// Después:
          Firme primero un{' '}
```

- [ ] **Step 3: coverage/\_components/by-tag-view.tsx — help text del drill-down**

```tsx
// línea 70 — reemplazar:
// Antes:
      : 'Elegí una key para ver su cobertura.';
// Después:
      : 'Seleccione una key para ver su cobertura.';

// línea 96 — reemplazar:
// Antes:
          Elegí una key del dropdown para ver detalle.
// Después:
          Seleccione una key del dropdown para ver detalle.
```

- [ ] **Step 4: coverage/page.tsx — subtítulo y banner sin contrato**

```tsx
// líneas 68-69 — reemplazar:
// Antes:
            ? 'Explorá la cobertura del contrato y drill-down por key.'
            : 'Explorá qué porcentaje del costo tiene cada key.'}
// Después:
            ? 'Explore la cobertura del contrato y haga drill-down por key.'
            : 'Explore qué porcentaje del costo tiene cada key.'}

// líneas 75-78 — reemplazar:
// Antes:
          <p className="font-medium">Firmá tu contrato para métricas estratégicas.</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Por ahora mostramos cobertura por la key con más costo detectada en tus datos. Esto es
            un proxy exploratorio.{' '}
// Después:
          <p className="font-medium">Firme el contrato para habilitar métricas estratégicas.</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Por ahora se muestra cobertura por la key con más costo detectada en los datos del
            tenant. Es un proxy exploratorio.{' '}
```

- [ ] **Step 5: quality-coverage-pills.tsx — tooltip "sin contrato"**

```tsx
// línea 42 — reemplazar:
// Antes:
                  : 'Firmá tu contrato para medir Cobertura.'
// Después:
                  : 'Firme el contrato para medir Cobertura.'
```

- [ ] **Step 6: contract-wizard.tsx — bloque "Tags detectados"**

```tsx
// líneas 180-185 — reemplazar:
// Antes:
        <h4 className="text-sm font-medium">Tags detectados en tus datos</h4>
        <p className="text-muted-foreground mt-1 text-xs">
          Estas tag keys ya aparecen en tu Fabric (últimos 90 días). Click en una para agregarla al
          contrato. Por default queda como &quot;Values libres&quot; — ajustá si querés values
          cerrados.
        </p>
// Después:
        <h4 className="text-sm font-medium">Tags detectados en los datos del tenant</h4>
        <p className="text-muted-foreground mt-1 text-xs">
          Estas tag keys ya aparecen en el workspace de Fabric (últimos 90 días). Haga clic en una
          para agregarla al contrato. Por defecto queda como &quot;Values libres&quot; — ajuste si
          requiere values cerrados.
        </p>

// línea 190 — reemplazar:
// Antes:
            No detectamos tag keys en los datos. Empezá desde cero con &quot;+ Agregar key&quot;.
// Después:
            No se detectaron tag keys en los datos. Empiece desde cero con &quot;+ Agregar key&quot;.
```

- [ ] **Step 7: contract-warning-banner.tsx — warnings de keys sin values**

```tsx
// línea 15 — reemplazar:
// Antes:
            La key <code className="font-mono">{w.key}</code> no tiene values declarados — reabrí el
            contrato para definirlos.
// Después:
            La key <code className="font-mono">{w.key}</code> no tiene values declarados — reabra el
            contrato para definirlos.
```

- [ ] **Step 8: Correr el test guardia y verificar GREEN**

Run: `pnpm --filter web test copy-no-voseo`
Expected: PASS — todos los archivos del directorio escaneado pasan la regex de voseo.

- [ ] **Step 9: Commit del cambio de copy (Green)**

```bash
git add apps/web/src/app/\(dashboard\)/tag-quality apps/web/src/components/tag-quality
git commit -m "fix(tag-quality): copy corporativo — voseo argentino → español neutro"
```

---

### Task 3: Verificación full (typecheck + tests + build)

- [ ] **Step 1: Typecheck**

Run: `pnpm --filter web typecheck`
Expected: PASS, sin errores nuevos. Si typescript se queja por `&quot;` en strings o por substitutions de JSX entities, revisar los reemplazos del Task 2 Step 6.

- [ ] **Step 2: Tests (incluye el guardia + baseline 246)**

Run: `pnpm --filter web test`
Expected: PASS. Baseline tag-quality pre-cambio = 246 tests (de `project_tag_quality_live_state`). Post-2.7.3 = 246 + N tests del guardia (uno por archivo escaneado en `apps/web/src/app/(dashboard)/tag-quality/` + `apps/web/src/components/tag-quality/` + 1 sanity test). Verificar que NO baja de 246.

- [ ] **Step 3: Build de producción**

Run: `pnpm --filter web build`
Expected: build OK, sin warnings nuevos. Memoria `feedback_next16_build_check` aplica — el build cazaría RSC boundary errors que vitest no ve, aunque para cambios de copy puro es improbable que rompa nada.

- [ ] **Step 4: Si build / typecheck / tests fallan → ROLLBACK y diagnosticar**

```bash
# Solo si algo falla y no se puede arreglar rápido:
git reset --hard HEAD~2  # vuelve antes del Red + Green
```

Memoria `feedback_ui_rollback_workflow` aplica: declarar rollback path explícito antes de cualquier push.

---

### Task 4: PR + merge (vía finishing-a-development-branch)

- [ ] **Step 1: Push del branch del worktree a origin**

```bash
git push -u origin <branch-name-del-worktree>
```

- [ ] **Step 2: Crear PR usando `gh pr create`**

Título sugerido: `fix(tag-quality): copy corporativo (Plan 2.7.3) — voseo → español neutro`

Body sugerido:

```
## Summary
- Plan 2.7.3: sweep de copy del feature "Analítica de Tags" para alinear con el estándar corporativo del producto (FinAiOps comercial, brief-grade).
- 13 ocurrencias de voseo argentino (Explorá, Elegí, Firmá, Empezá, ajustá, querés, reabrí, "tu contrato", "tus datos") reemplazadas por español neutro impersonal (Explore, Seleccione, Firme, Empiece, ajuste, requiere, reabra, "el contrato", "los datos del tenant") en 7 archivos UI.
- Test guardia `copy-no-voseo.test.ts` bloquea regresiones futuras vía regex sobre archivos UI de `tag-quality`.

## Out of scope
- `apps/web/src/app/(auth)/sign-in/page.tsx:36` ("Iniciá sesión con tu cuenta Microsoft") — fuera del feature Tag Quality. Candidato a sweep separado.

## Test plan
- [x] `pnpm --filter web test` (guardia GREEN + baseline 246)
- [x] `pnpm --filter web typecheck`
- [x] `pnpm --filter web build`
- [ ] Smoke manual post-deploy: 4 pantallas (overview, coverage, contract, contract/edit) — verificar NO voseo visible.
```

- [ ] **Step 3: Esperar CI verde + merge (squash)**

```bash
gh pr view --json statusCheckRollup
# Cuando todo verde:
gh pr merge --squash --delete-branch
```

- [ ] **Step 4: ExitWorktree y pull origin/main**

```bash
# Volver al working tree principal y sincronizar:
ExitWorktree
git pull origin main
```

---

### Task 5: Smoke manual post-deploy (4 pantallas)

CD pipeline despliega auto en `finaiops-web` Container App. Esperar ~3-5 min post-merge.

- [ ] **Step 1: Verificar que el deploy terminó**

```bash
az containerapp revision list -g rg-finaiops-prod -n finaiops-web \
  --query "[?properties.active==\`true\`].{name:name,active:properties.active,created:properties.createdTime}" -o table
# La revision activa debe ser una creada DESPUÉS del merge.
```

- [ ] **Step 2: Smoke en `https://finance.ti724.com/tag-quality/overview`**

Verificar visualmente:

- Pill Calidad: dice "Próximamente" — sin voseo (no se tocó, baseline).
- Pill Cobertura: si el tooltip se ve al hacer hover sobre "—", debe decir "Firme el contrato para medir Cobertura." (NO "Firmá").
- Sección Quick Wins: sin voseo.
- CTA "Ver todo en Cobertura →": sin voseo.

- [ ] **Step 3: Smoke en `https://finance.ti724.com/tag-quality/coverage`**

Verificar visualmente:

- Subtítulo bajo "Cobertura" (header): debe decir "Explore la cobertura del contrato y haga drill-down por key." (con contrato firmado) o "Explore qué porcentaje del costo tiene cada key." (sin contrato). NO debe aparecer "Explorá".
- Banner ámbar sin contrato (si aplica al tenant TI724): "Firme el contrato para habilitar métricas estratégicas." + "...detectada en los datos del tenant. Es un proxy exploratorio."
- Help text bajo la pill grande (cuando no hay key seleccionada o sin contrato): "Seleccione una key para ver su cobertura."
- Texto "Seleccione una key del dropdown para ver detalle." aparece cuando no se elige nada del dropdown.

- [ ] **Step 4: Smoke en `https://finance.ti724.com/tag-quality/contract`**

Verificar visualmente:

- Si tenant tiene contrato (TI724 v1 sí): se ve el contrato vigente, header "Reabrir contrato" — sin voseo (eso es infinitivo, ok).
- Si fuera tenant sin contrato (no aplicará en TI724 prod, pero confirmar copy en el código del Task 2 Step 1): "El tenant aún no tiene un contrato de Analítica de Tags firmado. Inicie el proceso..."

- [ ] **Step 5: Smoke en `https://finance.ti724.com/tag-quality/contract/edit`**

Verificar visualmente:

- Wizard ContractWizard:
  - Header "Tags detectados en los datos del tenant" (no "tus datos").
  - Parágrafo: "Estas tag keys ya aparecen en el workspace de Fabric... Haga clic en una para agregarla al contrato. Por defecto queda como 'Values libres' — ajuste si requiere values cerrados." (no "ajustá si querés").
  - Empty state si no hay detected: "No se detectaron tag keys en los datos. Empiece desde cero..."
- Si hay warning de keys sin values en el `ContractWarningBanner`: "...no tiene values declarados — reabra el contrato para definirlos." (no "reabrí").

- [ ] **Step 6: Update STATE.md y memoria**

Actualizar `docs/STATE.md` con la entrada del Plan 2.7.3:

```
### 2026-06-02 — Plan 2.7.3: copy corporativo
- 13 ocurrencias de voseo argentino reemplazadas por español neutro en 7 archivos UI de `/tag-quality/*`.
- Test guardia `apps/web/tests/unit/copy-no-voseo.test.ts` bloquea regresiones.
- Out of scope: `sign-in/page.tsx` (anotado para sweep separado).
```

Actualizar `project_tag_quality_plan1_live_state` para reflejar Plan 2.7.3 LIVE en la lista de cambios y agregar el guardia a "Cosas que YA están limpias".

- [ ] **Step 7: Commit STATE update**

```bash
git add docs/STATE.md
git commit -m "docs(STATE): 2026-06-02 — Plan 2.7.3 copy corporativo LIVE"
git push origin main
```

---

## Notas / decisiones

- **Estilo elegido**: español neutro **impersonal** (Firme/Explore/Seleccione/Empiece/Reabra/Ajuste). Razón: más corporativo y unbranded, evita "Explora" (tuteo sin tilde) que podría leerse como casual. Tuteo se reserva para si el impersonal queda artificial — no fue el caso en ningún reemplazo.
- **"tu contrato" → "el contrato"** (no "su contrato"): suena más natural en UI. El contexto del usuario logueado ya implica posesión.
- **"tu Fabric" → "el workspace de Fabric"**: precisión técnica además de neutralidad. Fabric es la plataforma, el workspace es el recurso del tenant.
- **Términos FinOps preservados**: Cobertura, Calidad, Compliance, Drift, drill-down (Spanglish técnico OK), Quick wins, Tag Quality Score, Values libres, Values cerrados, Requerida.
- **El guardia es regex sobre archivos** — no lee el AST. Es suficiente para voseo (formas inflectivas únicas) y es trivial de mantener. Si en el futuro un archivo legítimo necesita usar la palabra "Empezá" (ej. tooltip que cita literalmente algo), agregar el archivo a una whitelist en el test o usar comentario inline.
