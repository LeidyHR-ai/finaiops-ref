# Plan 2.7.2 Hotfix BRIEF — Pill grande no muestra agregado del contrato por default

**Fecha:** 2026-06-01
**Plan anterior:** [Plan 2.7.1 Hotfix](2026-05-31-tag-quality-plan-2-7-1-hotfix.md) ✅ LIVE (commit `a8e7b4a`)
**Tipo:** Hotfix UI. Sin DB, sin Anthropic.

## Bug

En `/tag-quality/coverage`, **al entrar a la pantalla sin haber tocado nada**, la pill grande NO muestra "Cobertura del contrato" agregado (promedio simple). Muestra **directo la cobertura de la primera key del contrato** (ej. `COBERTURA DE ENVIRONMENT 31%`).

El subtítulo dice "Explorá la cobertura del contrato y drill-down por key" — promete agregado + drill-down. Pero la pill nunca muestra el agregado del contrato. El cliente no puede ver el promedio simple del contrato a menos que haya una opción "sin filtro" en el dropdown, y por la captura no la hay.

## Estado esperado (Plan 2.6 original)

| Estado                                               | Pill grande                                                                        |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Entrada sin selección (default con contrato firmado) | `Cobertura del contrato` + promedio simple de Cobertura-key de las keys requeridas |
| Dropdown → key del contrato                          | `Cobertura de {key}` + % de esa key (FIX de Plan 2.7.1, OK)                        |
| Dropdown → key fuera del contrato                    | `Cobertura de {key}` + % via `getSingleKeyCoverage`                                |
| Sin contrato firmado                                 | Banner "Firmá tu contrato" + key con más costo como default                        |

## Root cause probable

`apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` — el `selectedKey` default está arrancando con un valor no-null (probable la primera key del contrato o la `defaultExplorerKey`), en lugar de `null`. Como Plan 2.7.1 cambió la lógica para que `selectedKey !== null` muestre la pill de esa key, el default termina mostrando una key específica en vez del agregado.

Verificar también:

- El dropdown `coverage-key-dropdown.tsx` — ¿tiene una opción "(agregado del contrato)" o "Todas las keys" como primer ítem? Si no, agregarla y que sea el default.
- La lógica del `searchParams.key` en page — si `key` no viene en URL, NO pre-seleccionar nada.

## Fix esperado

Dos cambios coordinados:

1. **`coverage/page.tsx`**: `selectedKey` default es `null` (NO la primera key del contrato). La lógica:
   ```typescript
   const selectedKey = sp.key ? pickStr(sp.key) : null; // sin key → null, NO defaultExplorerKey
   ```
2. **`coverage-key-dropdown.tsx`**: agregar primer ítem `{ value: null, label: 'Cobertura del contrato (agregado)' }` que renderiza como default cuando no hay key. Al cambiar a una key específica, navega con `?key=...`. Al elegir el ítem agregado, navega sin query param o con `?key=` vacío.
3. **Render de la pill** en page: si `selectedKey === null` → muestra `metrics.cobertura` (agregado del contrato) con label "Cobertura del contrato". Si `selectedKey` está en el contrato → key específica. Si está fuera del contrato → `getSingleKeyCoverage`.

## Tests esperados

3 tests en el page o en componente del explorador:

1. Sin `?key=` en URL → pill renderiza `metrics.cobertura` con label "Cobertura del contrato".
2. `?key=Environment` (key del contrato) → pill renderiza `metrics.byKey[Environment].cobertura` con label "Cobertura de Environment".
3. `?key=OtraNoCanonica` (key fuera del contrato) → pill renderiza `getSingleKeyCoverage` con label "Cobertura de OtraNoCanonica".

## Estimación

1-2 archivos UI, 1 commit, 3 tests, PR + merge + deploy. ~30 min con subagent-driven.

## Smoke test post-deploy

3 clicks en `https://finance.ti724.com/tag-quality/coverage`:

1. **Entrar sin tocar nada** → pill grande dice "Cobertura del contrato" con el promedio simple de las keys requeridas. (Hoy con contrato Owner-sin-values muestra `—`. Cuando el cliente firme v2 con keys reales, muestra número real.)
2. **Elegir Environment del dropdown** → pill cambia a "Cobertura de Environment" con su %.
3. **Elegir "Cobertura del contrato (agregado)"** (primer ítem del dropdown) → vuelve al estado 1.

## Prompt template para sesión nueva

Copy-paste:

```
Vamos con Plan 2.7.2 — hotfix UI del explorador de /tag-quality/coverage. La pill grande no muestra el agregado del contrato por default — va directo a la primera key.

Antes de cualquier acción, leé:
1. La memoria project_tag_quality_live_state.
2. El brief: docs/superpowers/plans/2026-06-01-tag-quality-plan-2-7-2-hotfix-brief.md

NO hay decisiones de diseño abiertas. Pasos directos:

1. Investigá apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx + coverage-key-dropdown.tsx para confirmar root cause.
2. Escribí plan TDD breve en docs/superpowers/plans/2026-06-01-tag-quality-plan-2-7-2-hotfix.md (3-4 tareas).
3. Push origin main ANTES de EnterWorktree.
4. Ejecución subagent-driven en worktree aislado.
5. PR + merge + deploy + smoke (verificar los 3 estados del brief).
6. Borrá el branch remoto del worktree después del merge (la sesión 2.7.1 lo dejó vivo — chequear en gh y borrar también ese de paso).
7. Actualizar project_tag_quality_live_state.

Sin Anthropic, sin DB, sin features nuevas.

Memorias críticas:
- feedback_worktree_baseref_local_commits_lost
- feedback_user_communication_style
- project_tag_quality_live_state
```
