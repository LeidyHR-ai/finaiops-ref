# Tag Quality → Analítica de Tags — Plan 2.7 BRIEF (Cleanup UI)

**Status:** Brief para arrancar nueva sesión subagent-driven. NO requiere brainstorm — todas las decisiones cerradas.

**Fecha:** 2026-05-31
**Plan anterior:** [Plan 2.6 Cobertura](2026-05-31-tag-quality-plan-2-6.md) ✅ LIVE (commit `63ac5e5`)

> **Disciplina**: este plan es **refactor de UI + cleanup de deuda**. Sin cambios funcionales nuevos, sin Anthropic, sin cambios de DB. La pestaña Calidad sigue como "Próximamente" hasta Plan 2.8.

---

## Objetivo

Renombrar y limpiar el feature Tag Quality:

1. **Renombrar feature** "Tag Quality" → **"Analítica de Tags"** (label visible en sidebar + H1 de las páginas). El nombre antiguo no refleja el alcance real (Cobertura + Calidad + Contrato).
2. **Eliminar 4 sub-páginas legacy** que no se rediseñaron post-Plan 2.6 y generan ruido: Consistencia, Alineación (Alignment), Tendencias, Plan IA.
3. **Limpiar deuda técnica acumulada** que ya está anotada en `project_tag_quality_live_state`.
4. **Mantener ruta `/tag-quality`** (no romper bookmarks externos del cliente). Solo cambia el label visible.

---

## Cambios concretos

### 1. Renombrar UI

- `apps/web/src/components/layout/sidebar.tsx` (o donde esté el nav lateral) — cambiar label "Tag Quality" por "Analítica de Tags".
- `apps/web/src/app/(dashboard)/tag-quality/layout.tsx` — quitar los 4 tabs muertos del nav interno, dejar solo Resumen + Cobertura + Contrato.
- `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx` — H1 del "Resumen" puede mencionar "Analítica de Tags" en breadcrumb si aplica.
- Cualquier otro lugar que diga "Tag Quality" como label visible (NO renombrar los identificadores de código, rutas, ni nombres de archivo — esos quedan).

### 2. Eliminar sub-páginas legacy

**Borrar carpetas y archivos completos**:

- `apps/web/src/app/(dashboard)/tag-quality/consistency/`
- `apps/web/src/app/(dashboard)/tag-quality/alignment/`
- `apps/web/src/app/(dashboard)/tag-quality/trends/`
- `apps/web/src/app/(dashboard)/tag-quality/plan-ai/`
- `apps/web/src/components/tag-quality/tag-quality-controls.tsx` (el dropdown legacy que ya nadie usa post-Plan 2.6).
- Tests asociados a esas páginas (si existen).

### 3. Limpieza de deuda técnica anotada

(De `project_tag_quality_live_state`)

- **`covered` unused** (variable/columna sobrante post-Plan 2.6 en `tag-coverage.ts` o `tag-quality-metrics.ts`) — eliminar.
- **`TAG_KEY_SAFE_RE` duplicado en 4 archivos** (`tag-coverage.ts`, `tag-json.ts`, `tags.ts`, `explorer.ts`) — consolidar en helper compartido `apps/web/src/lib/tag-quality/tag-key-safe.ts` (o equivalente). NO cambiar la regex en este plan — solo unificar las copias actuales para frenar el drift.
- **Sincronización `dropdown ↔ defaultExplorerKey`** flageada en Plan 2.6 — verificar y resolver si es bug real, dejar comment si es solo polish.
- **Tests timezone-flaky skipped en `parse-global-filters`** (PR #9 del Plan 2.6) — fix con `firstOfMonth()` del producto. Quitar el `.skip` cuando los tests pasen.

### 4. Sub-páginas que QUEDAN

- `/tag-quality/overview` (Resumen) — pill Cobertura real, pill Calidad "Próximamente".
- `/tag-quality/coverage` (Cobertura) — explorador con drill-down de Plan 2.6.
- `/tag-quality/contract` + `/contract/edit` + `/contract/sub-overrides` — flujo de Contrato de Plan 1 + 1.5.

### 5. Docs

- **STATE.md** — actualizar tabla de Features en producción: quitar las 4 sub-páginas eliminadas. Cambiar "Tag Quality (5 subpáginas)" por "Analítica de Tags (3 sub-páginas + flujo de contrato)".
- **Spec maestro** (`docs/superpowers/specs/2026-05-30-tag-quality-design.md`) — agregar nota al header indicando que el feature se renombró a "Analítica de Tags" en UI. NO renombrar el archivo del spec.
- **Memoria `project_tag_quality_live_state`** — al final del plan, actualizar con el cleanup hecho y deuda restante.

---

## Roadmap actualizado

| Plan                                    | Status                                      | Entrega                                                                             |
| --------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1 — Foundation                          | ✅ LIVE                                     | Schema + contrato + blob + wizard                                                   |
| 1.5 — Validación + scan detected        | ✅ LIVE                                     |                                                                                     |
| 2 — Métricas + UI (concepto inicial)    | ✅ LIVE                                     |                                                                                     |
| 2.5 — Hotfix bugs Plan 2                | ✅ LIVE                                     |                                                                                     |
| 2.6 — Cobertura re-modelada             | ✅ LIVE                                     | Explorador + promedio simple                                                        |
| **2.7 — Cleanup UI (este)**             | **NEXT**                                    | Rename "Analítica de Tags" + eliminar 4 sub-páginas legacy + consolidar deuda chica |
| 2.8 — Calidad-key                       | Pending                                     | Dispersión ortográfica de keys (algorítmico)                                        |
| 2.9 — Cobertura-value                   | Pending                                     | Distribución de costos por value dentro de key                                      |
| 3 — Anthropic nightly + Calidad nivel 2 | Pending                                     | Detección semántica + razón en español                                              |
| 4 — Silencios                           | Pending                                     |                                                                                     |
| 5 — Alertas                             | Pending                                     |                                                                                     |
| 6 — Historia                            | Pending                                     |                                                                                     |
| 7 — Anthropic conversacional al firmar  | Pending                                     |                                                                                     |
| 8 — Migración del feature viejo         | Pending → **parcialmente cubierto por 2.7** |                                                                                     |

---

## Prompt template para arrancar la nueva sesión

Copy-paste en sesión nueva, parada en `~/FinAiOps`:

```
Vamos con Plan 2.7 de Tag Quality — cleanup de UI y deuda técnica. Refactor puro, sin features nuevas.

Antes de cualquier acción, leé en orden:
1. La memoria project_tag_quality_live_state (estado vivo, incluye deuda anotada).
2. El brief: docs/superpowers/plans/2026-05-31-tag-quality-plan-2-7-cleanup-brief.md

NO HAY decisiones de diseño abiertas — el brief tiene todas las decisiones cerradas. Pasos directos:

1. Escribí plan TDD en docs/superpowers/plans/2026-05-31-tag-quality-plan-2-7.md (~6-8 tareas).
2. Push origin main ANTES de EnterWorktree (lección Plan 1).
3. Ejecución subagent-driven en worktree aislado, sin pausar entre tareas mecánicas.
4. PR + merge + deploy + cleanup del worktree + actualización de project_tag_quality_live_state + STATE.md + nota en spec maestro.

NO TOCAR Calidad ni Anthropic. La pill Calidad sigue como "Próximamente" hasta Plan 2.8.

Memorias críticas:
- feedback_no_stdout_leak_for_creds
- feedback_worktree_baseref_local_commits_lost
- feedback_user_communication_style
- project_tag_quality_live_state
- feedback_finaiops_brand_only (Numerario deprecado)

Sin Anthropic en Plan 2.7. Sin cambios de DB. Solo refactor de UI + cleanup.
```
