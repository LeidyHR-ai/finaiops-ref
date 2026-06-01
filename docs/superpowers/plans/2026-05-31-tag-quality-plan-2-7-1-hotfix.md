# Plan 2.7.1 — Hotfix: drill-down por key del contrato no recalcula la pill grande

**Fecha:** 2026-05-31
**Brief:** [2026-05-31-tag-quality-plan-2-7-1-hotfix-brief.md](./2026-05-31-tag-quality-plan-2-7-1-hotfix-brief.md)
**Tipo:** Hotfix de UI. Sin DB, sin Anthropic, sin features nuevas.
**Estimación:** 1 commit, 1-2 archivos productivos + 1 archivo de tests.

## Root cause confirmado

`apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx:49-61` renderiza una pill grande que siempre usa `coberturaContrato` y siempre rotula "Cobertura del contrato", sin importar `selectedKey`. La card del detalle (línea 78-101) sí cambia con la selección, pero la pill grande no.

`page.tsx` ya pasa todo lo necesario al componente (`selectedKey`, `byKey`, `nonContractMetric`, `coberturaContrato`, `contractKeyNames`) — el bug es 100% en el render de la pill grande.

## Reglas

- TDD estricto: tests rojos primero, fix después, verde después.
- Tests UI nuevos en `.test.tsx` con `@testing-library/react` (ya instalado, happy-dom env activo).
- Sin tocar `page.tsx` salvo que el fix lo requiera (preferencia: arreglar dentro de `by-tag-view.tsx`).
- Labels deben dejar de mentir: si el usuario eligió la key X, la pill grande dice "Cobertura de X" y no "Cobertura del contrato".

## Tareas

### Task 1 — Tests rojos para la pill grande del explorador

**Archivo nuevo:** `apps/web/tests/unit/by-tag-view.test.tsx`

Renderizá `<ByTagView>` con `@testing-library/react` cubriendo 3 escenarios. En cada uno, el assertion clave es **qué % y qué label muestra la pill grande** (la del bloque uppercase + 4xl).

1. **Sin selección + contrato firmado** (`selectedKey={null}`, `hasContract=true`, `coberturaContrato=0.42`):
   - pill grande muestra `42%`.
   - label dice "Cobertura del contrato".

2. **Selección de key del contrato** (`selectedKey="Owner"`, `byKey` contiene `{ key: "Owner", cobertura: 0.75, ... }`, `contractKeyNames=["Owner"]`, `coberturaContrato=0.42`):
   - pill grande muestra `75%` (NO `42%`).
   - label dice algo como "Cobertura de Owner" (no "Cobertura del contrato").

3. **Selección de key fuera del contrato** (`selectedKey="env"`, `contractKeyNames=["Owner"]`, `nonContractMetric={ key: "env", cobertura: 0.9, costMonth: 1000 }`, `coberturaContrato=0.42`, `hasContract=true`):
   - pill grande muestra `90%`.
   - label dice "Cobertura de env".

Correr con `pnpm --filter web test by-tag-view`. Deben fallar todos antes del fix.

### Task 2 — Fix en `by-tag-view.tsx`

En `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`:

1. Calcular dentro del componente:

   ```ts
   const displayedCobertura: number | null =
     selectedKey === null
       ? coberturaContrato
       : contractFound
         ? contractFound.cobertura
         : (nonContractMetric?.cobertura ?? null);

   const displayedLabel =
     selectedKey === null ? 'Cobertura del contrato' : `Cobertura de ${selectedKey}`;
   ```

2. Reemplazar en la pill grande:
   - `{fmtPct(coberturaContrato)}` → `{fmtPct(displayedCobertura)}`.
   - el texto literal `Cobertura del contrato` → `{displayedLabel}`.
3. Mantener la copy bajo el número ("Promedio simple sobre las keys requeridas…") **solo** cuando `selectedKey === null` (con contrato). Cuando hay selección, esa copy ya no aplica — quitarla o reemplazarla con copy contextual breve por key (p. ej. "% del costo del mes con value no vacío en `${selectedKey}`"). Mantener consistente con el subtitulo actual de las cards.
4. La condición externa `{hasContract && (…)}` se mantiene: sin contrato, la pill grande sigue oculta (la página entera ya cambia copy via banner).

Re-correr tests Task 1 → verde.

### Task 3 — Verificación local

Ejecutar **en orden** desde la raíz:

1. `pnpm --filter web test` — toda la suite debe quedar verde (incluye los nuevos tests).
2. `pnpm --filter web typecheck` — sin errores.
3. `pnpm --filter web build` — Next 16 build verde (RSC boundary check). Esto es obligatorio por la memoria `feedback_next16_build_check`.

Si alguno falla, no avanzar a Task 4.

### Task 4 — PR + merge + deploy + smoke + memoria

1. Commit con mensaje del estilo del repo (`fix(tag-quality): …`).
2. PR con título corto + cuerpo describiendo: bug, fix, tests añadidos.
3. Mergear con squash a `main`.
4. Esperar deploy del Container App (CD automático). Confirmar revisión nueva con `az containerapp show -g rg-finaiops-prod -n finaiops-web --query "properties.latestRevisionName"`.
5. Smoke test prod en `https://finance.ti724.com/tag-quality/coverage`:
   - Default load → pill grande dice "Cobertura del contrato" con % agregado (o "—" si el contrato TI724 v1 sigue con Owner sin values).
   - Elegir `Owner` (única key del contrato actual) → pill cambia a "Cobertura de Owner" con el % de Owner.
   - Elegir una key fuera del contrato (alguna de "Otras detectadas") → pill muestra el % de esa key.
6. Actualizar `project_tag_quality_live_state` en memoria con: commit del fix, archivos tocados, fecha de deploy.

## Out of scope

- Reintroducir cómputo real de Calidad (Plan 2.8).
- Borrar columna SQL `cost_covered` de `tag-coverage.ts` (deuda Plan 2.8).
- Exportar `UNSAFE_TAG_KEY_ERROR_PREFIX` como const (Minor del code review de Plan 2.7).
- Cualquier cambio en el contrato TI724 v1 (sigue con Owner sin values; workaround documentado).
