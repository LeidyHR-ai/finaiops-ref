# Tag Quality — Plan 2.5 Hotfix BRIEF

**Status:** Brief para arrancar nueva sesión subagent-driven. NO es el plan formal — la nueva sesión escribe el plan TDD detallado al iniciar.

**Fecha:** 2026-05-31
**Plan anterior:** [Plan 2 Métricas + UI](2026-05-31-tag-quality-plan-2.md) ✅ LIVE 2026-05-31 (commit `d473f1f`)
**Spec maestro:** [Tag Quality redesign](../specs/2026-05-30-tag-quality-design.md)

---

## Qué pasó

El cliente firmó el primer contrato real (`Owner` requerida + values rotos del bug Plan 1.5) y al revisar la UI post-deploy de Plan 2 reportó 4 hallazgos. Tras audit, **3 son bugs reales de Plan 2** y **1 es deuda legacy del feature viejo no tocada por Plan 2 pero que vale resolver oportunamente con un fix barato (~30 min)**.

## Los 4 fixes en este hotfix

### Fix A — Calidad 100% falso cuando el contrato tiene keys requeridas sin values usables

**Síntoma**: el cliente ve `Calidad 100%` cuando su realidad es 0% cobertura sobre la única key requerida (`Owner`). El UI debería mostrar `—` (el componente `QualityCoveragePills` ya lo soporta, pero nunca recibe `null`).

**Root cause**: en `apps/web/src/server/services/tag-quality-metrics.ts` líneas 64-74, el cómputo de Calidad por sub tiene esta "decision 8" deliberada:

> For keys with no usable values, the SQL canonical check falls back to presence-only, so canonical=present and ratio=1.0

Eso significa: cuando una key requerida del contrato tiene `is_open_set=false` Y no tiene values canónicos (= contrato Owner v1 actual del cliente), el SQL devuelve `cost_canonical = cost_present` para cualquier recurso con la key presente. Luego ratio = canonical/present = 1.0. Por sub: ratio = 1.0. Tenant agregado: Calidad = 1.0 = 100%.

**Fix**: revertir esa decision. Cuando una key required tiene `hasUsableValues=false`, **excluirla del cómputo de Calidad** (no contribuye al promedio). El warning visual ya se emite (`ContractWarningBanner`). Si TODAS las required no tienen values usables, Calidad = `null` → UI muestra `—`.

**Archivos esperados**:

- `apps/web/src/server/services/tag-quality-metrics.ts` — modificar `aggregateMetrics`. Skip keys sin values usables del loop de ratios (líneas 67-74).
- `apps/web/src/lib/fabric/queries/tag-coverage.ts` — si la lógica del SQL falla-a-presence-only está acá, también ajustar (o dejar el fallback en SQL pero filtrar en TS).
- Test nuevo: `tag-quality-metrics.test.ts` — caso "single required key without values → calidad null".

### Fix B — Cobertura "Por tag específico" muestra dropdown completo pero solo data en las firmadas del contrato

**Síntoma**: el dropdown `coverage-key-dropdown.tsx` muestra dos grupos correctamente: "Canónicas del contrato" + "Otras detectadas en silver". Pero al seleccionar una "Otra detectada", la vista no muestra métricas.

**Root cause**: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` línea 59 pasa `byKey={metrics.byKey}` al `<ByTagView>`. `metrics.byKey` viene de `getTagQualityMetrics(tenantId)` que **solo computa keys del contrato firmado**. Las keys no canónicas no tienen entrada en `byKey` → la vista renderiza vacío.

**Fix**: para keys NO en el contrato, hacer una query separada a `monthly_spend_by_tag` que devuelva solo la cobertura de esa key (sin Calidad, porque sin values canónicos definidos la Calidad no aplica). Mostrar la vista "Por tag específico" con esta data alternativa. La spec dice:

> "Por tag específico — Cobertura por costo de UNA key elegida del dropdown — canónica o no — Siempre, incluso sin contrato"

**Archivos esperados**:

- `apps/web/src/lib/fabric/queries/tag-coverage.ts` o `tags.ts` — nueva función `getSingleKeyCoverage(keyName, opts)` que devuelve `{cobertura, costMonth}` (sin calidad).
- `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` — branching: si `selectedKey` está en `contractKeyNames`, usar `metrics.byKey`; si no, llamar `getSingleKeyCoverage`.
- `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx` — adaptar props para soportar el caso no-contractual (Calidad = `—` o "no aplica sin contrato declarado").

### Fix C — Filtro sub no aplica en `/coverage?view=by-tag` ni `?view=matrix`

**Síntoma**: el cliente probó el filtro de sub en esas vistas, "no funciona" (no detalló el control, asumir que tocó algo visual o agregó `?sub=<id>` a la URL).

**Root cause**: ni `overview/page.tsx` ni `coverage/page.tsx` parsean ni propagan el filter de sub. `getTagQualityMetrics(tenantId)` no toma sub filter. La query SQL en `tag-coverage.ts` devuelve **una fila por sub** (`bySub`) pero las páginas agregan TODOS los subs al UI sin permitir filtrar.

**Fix**: cadena completa de propagación del filter:

1. `apps/web/src/server/services/tag-quality-metrics.ts` — `getTagQualityMetrics(tenantId, opts?: { subAccountId?: string })`. Si `subAccountId` viene, filtrar `bySub` a esa sub antes del agregado del tenant (o aplicar en SQL).
2. `apps/web/src/lib/fabric/queries/tag-coverage.ts` — `runTagCoverage` soportar `subAccountId` opcional (WHERE adicional en el SQL).
3. `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx` y `coverage/page.tsx` — leer `sp.sub` (string), pasarlo a la función.
4. Control visual: verificar si `CoverageTabs` ya tiene dropdown de subs. Si sí, asegurar que cambia el `?sub=` query param (pattern nuqs probable). Si no, agregar.
5. Test nuevo: verificar que con `?sub=foo` los metrics son los de esa sub y no los del tenant agregado.

### Fix D (plus, ~30 min) — Pestaña Consistencia con dropdown dinámico

**Síntoma**: la pestaña `/tag-quality/consistency` (legacy Fase 0) tiene un dropdown hardcoded con 2 opciones (`Application_Service`, `Environment`). El cliente solo puede analizar consistencia de esas dos keys. Documentado como deuda P3 en STATE.md.

**NO es bug de Plan 2** — esta pestaña no fue tocada por Plan 2 ni por el rediseño. Pero la fix es barata y mejora la usabilidad del feature legacy mientras Plan 3/8 no lo reemplacen.

**Fix**: el componente `apps/web/src/components/tag-quality/tag-quality-controls.tsx` (probable, verificar) tiene el dropdown hardcoded. Reemplazarlo por la lista dinámica de `GET /api/tag-contract/detected-tags` (endpoint ya existe del Plan 1.5b). UI: mantener el shape del dropdown actual; solo cambiar el origen de la lista.

**Archivos esperados**:

- `apps/web/src/components/tag-quality/tag-quality-controls.tsx` — fetch del endpoint en `useEffect` o RSC + render dinámico.
- Mantener fallback a `['Application_Service', 'Environment']` si el endpoint falla, para no romper en error de Fabric.

---

## Audit findings que la nueva sesión debe contemplar

1. **Tests del Plan 2 actuales**: 207 pass. Después del hotfix deberían ser 210+ (3-4 tests nuevos por fix). NO romper los existentes.

2. **El contrato del cliente sigue en estado "Owner con values rotos"** (Plan 1.5b's known bug). Plan 2.5 NO requiere que el cliente arregle el contrato — el fix A justamente atiende el caso de Owner sin values usables. Cuando el cliente reabra y firme v2 con values reales, el banner ámbar desaparece y Calidad se vuelve a computar.

3. **Spec maestro recuperado**: `docs/superpowers/specs/2026-05-30-tag-quality-design.md` está vivo en main (commit `68579f6`). Léelo cuando tengas dudas conceptuales sobre Calidad/Cobertura.

4. **Drizzle bookkeeping desincronizado** (deuda Plan 1) — sigue así, no aplica a Plan 2.5 (read-only, no migrations).

5. **MFA del az CLI** expira ~cada 8h. Si Plan 2.5 necesita verificar algo contra prod (E2E test), MFA refresh: `az login --tenant 0794e87e-5c66-4a45-a83d-6c775a893785 --scope https://management.core.windows.net//.default`.

6. **Push antes de worktree** — recordar la lección Plan 1: `git push origin main` ANTES de `EnterWorktree`, sino los commits locales quedan dangling. Ver memoria `feedback_worktree_baseref_local_commits_lost`.

7. **No tocar sub-páginas legacy** `/consistency`, `/alignment`, `/trends`, `/plan-ai` salvo Fix D (Consistencia dropdown). Su rediseño es Plan 3 / 6 / 8.

---

## Prompt template para arrancar la nueva sesión

Copy-paste en sesión nueva, parada en `~/FinAiOps`:

```
Vamos con Plan 2.5 (hotfix) de Tag Quality. Plan 2 está LIVE pero tiene 3 bugs reales descubiertos en validación + 1 plus barato.

Antes de cualquier acción, leé en orden:
1. La memoria project_tag_quality_plan1_live_state (estado vivo).
2. El brief: docs/superpowers/plans/2026-05-31-tag-quality-plan-2-5-hotfix-brief.md
3. Solo si tenés dudas conceptuales, abrí docs/superpowers/specs/2026-05-30-tag-quality-design.md.

Después de leer, hacé brainstorm CORTO conmigo (3-5 intercambios máx) para confirmar los matices de cada fix (por ejemplo: cómo se muestra la Calidad "—" en Matrix view, cómo es el control visual del filtro sub). Cuando confirmes, escribí un plan TDD breve en docs/superpowers/plans/2026-05-31-tag-quality-plan-2-5-hotfix.md (probablemente 6-8 tareas) y arrancá ejecución subagent-driven en worktree aislado, sin pedirme confirmación entre tareas mecánicas.

Recordá: push origin main ANTES de EnterWorktree (lección del incidente Plan 1).

Memorias críticas:
- feedback_no_stdout_leak_for_creds (CRÍTICO para creds)
- feedback_worktree_baseref_local_commits_lost (push antes del worktree)
- feedback_user_communication_style (no soy programador, tie everything to lo que veo)
- project_tag_quality_plan1_live_state (estado vivo)
- feedback_tag_quality_canonical_stability (no flip-flop de canonical)

Sin Claude/Anthropic en Plan 2.5 — bugs son lógica SQL/TS pura.
```

---

## Anexo: decisiones de brainstorm (2026-05-31)

Confirmadas con el cliente antes de escribir el plan TDD:

1. **Fix A — null propagation.** En `aggregateMetrics`:
   - Loop sub-level (líneas 67-74 originales) **skipea** keys required cuando `hasUsableValues(k.values)===false`. Si todos los required de un sub son unusable → calidad del sub = `null`.
   - `byKey[k].calidad` para required-no-values = `null` (no `1.0`).
   - Tenant agregado: si todos los subs son `null` → agregado = `null` → pill muestra `—` (UX ya existe).
   - Matrix view: el componente `Bar` ya maneja `null` con "n/a" italic → no se toca UI de matriz.

2. **Fix B — non-canonical key UX.** Misma card que canonical. Hint debajo del título: "No canónica · firmá si querés calidad". Columna Cobertura con %, columna Calidad muestra "no aplica · sin contrato". Nueva función `getSingleKeyCoverage(keyName, opts?)` devuelve `{cobertura, costMonth}` (sin calidad). `ByTagView` recibe prop `isCanonical: boolean`.

3. **Fix C — Sub filter a layout.** Dropdown Subscription se mueve de `CoverageTabs` al `tag-quality/layout.tsx` (nuevo `SubFilterBar` client component, render arriba de las tabs/contenido). nuqs `?sub=` con `{shallow:false}`. `getTagQualityMetrics(tenantId, { subAccountId? })` filtra al SQL (`AND SubAccountId = @subId`). Tanto Overview como Cobertura leen `?sub=` y filtran. `CoverageTabs` queda solo con las 3 tabs.

4. **Fix D — Alcance Consistencia + Alignment.** `TagQualityControls` cambia origen a `/api/tag-contract/detected-tags` (mismo patrón que `CoverageKeyDropdown`). Fallback `['Application_Service', 'Environment']` si fetch falla. Ambas pestañas legacy heredan el fix.

## Roadmap

| Plan                                             | Status                | Entrega                                |
| ------------------------------------------------ | --------------------- | -------------------------------------- |
| 1 — Foundation                                   | ✅ LIVE 2026-05-31    | Schema, contrato, blob, wizard         |
| 1.5a — Hotfix validación wizard                  | ✅ LIVE 2026-05-31    | Defense in depth                       |
| 1.5b — Detected tags scan                        | ✅ LIVE 2026-05-31    | Lista tags reales con click-to-add     |
| 2 — Métricas + UI principal                      | ✅ LIVE 2026-05-31    | Calidad/Cobertura, 3 vistas            |
| **2.5 — Hotfix bugs Plan 2 + Consistencia plus** | **NEXT (este brief)** | 4 fixes                                |
| 3 — Claude nightly batch                         | Pending               | Detección semántica + razón en español |
| 4 — Silencios unificados                         | Pending               |                                        |
| 5 — Alertas (Novedades)                          | Pending               |                                        |
| 6 — Historia                                     | Pending               |                                        |
| 7 — Claude conversacional al firmar              | Pending               |                                        |
| 8 — Migración del feature viejo                  | Pending               |                                        |
