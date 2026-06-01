# Plan 2.7.1 Hotfix BRIEF — Drill-down por key del contrato no recalcula %

**Fecha:** 2026-05-31
**Plan anterior:** [Plan 2.7 Cleanup](2026-05-31-tag-quality-plan-2-7.md) ✅ LIVE (commit `5685296`)
**Tipo:** Hotfix de UI. Sin DB, sin cambios de modelo, sin Anthropic.

## Bug

En `/tag-quality/coverage`, cuando el cliente elige del dropdown una key **que está firmada en el contrato**, la pill grande "Cobertura" sigue mostrando el **% agregado del contrato** (promedio simple) en lugar del % específico de la key. El costo que muestra abajo SÍ es de la key seleccionada — eso confirma que el dato del backend llega bien — pero el % no se actualiza.

Las keys **fuera del contrato** ("Otras detectadas") SÍ funcionan: cuando se eligen, la pill muestra el % de cobertura de esa key. Eso es porque usan una rama distinta del routing (`getSingleKeyCoverage`).

## Root cause probable

`apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` — la lógica del componente que renderiza la pill grande no está leyendo `metrics.byKey[selectedKey].cobertura` cuando la key seleccionada está en `contractKeyNames`. Probable que renderice `metrics.cobertura` (el agregado del contrato) sin importar la selección. Verificar también `coverage-tabs.tsx` o el componente padre del explorador del Plan 2.6.

## Fix esperado

En `coverage/page.tsx` (o componente del explorador):

```typescript
// Antes (probable bug):
const displayedCobertura = metrics.cobertura; // agregado del contrato, sin importar selección

// Después:
const displayedCobertura =
  selectedKey && contractKeyNames.includes(selectedKey)
    ? (metrics.byKey.find((k) => k.key === selectedKey)?.cobertura ?? null)
    : nonContractCoverage; // viene de getSingleKeyCoverage para keys fuera del contrato

// Si selectedKey es null (estado default con contrato firmado), entonces displayedCobertura = metrics.cobertura (el agregado).
```

La labelitos "Cobertura del contrato" vs "Cobertura de {selectedKey}" también debe actualizarse para no mentir.

## Tests esperados

`apps/web/tests/unit/coverage-page.test.tsx` (o similar) o test de routing en `tag-quality-metrics.test.ts`:

1. Sin selección + contrato firmado → muestra `metrics.cobertura` (agregado).
2. Selección de key del contrato → muestra `metrics.byKey[key].cobertura` (específica).
3. Selección de key fuera del contrato → muestra `getSingleKeyCoverage` (rama existente).

## Estimación

1-2 archivos UI. 1 commit. PR + merge + deploy de ~10 min. Plan TDD probable 3-4 tareas.

## Prompt template para sesión nueva

Copy-paste en sesión nueva, parada en `~/FinAiOps`:

```
Vamos con Plan 2.7.1 — hotfix UI del explorador de /tag-quality/coverage. Drill-down por key del contrato no actualiza el % de la pill.

Antes de cualquier acción, leé:
1. La memoria project_tag_quality_live_state.
2. El brief: docs/superpowers/plans/2026-05-31-tag-quality-plan-2-7-1-hotfix-brief.md

NO hay decisiones de diseño abiertas. Pasos directos:

1. Investigá apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx (y componentes hijos del explorador Plan 2.6) para confirmar root cause.
2. Escribí plan TDD breve en docs/superpowers/plans/2026-05-31-tag-quality-plan-2-7-1-hotfix.md (3-4 tareas).
3. Push origin main ANTES de EnterWorktree.
4. Ejecución subagent-driven en worktree aislado.
5. PR + merge + deploy + smoke test (verificar que al elegir una key del contrato la pill cambia al % de esa key).
6. Actualizar project_tag_quality_live_state con el fix.

Sin Anthropic, sin DB, sin features nuevas. Solo UI.

Memorias críticas:
- feedback_worktree_baseref_local_commits_lost (push antes de worktree)
- feedback_user_communication_style
- project_tag_quality_live_state
```
