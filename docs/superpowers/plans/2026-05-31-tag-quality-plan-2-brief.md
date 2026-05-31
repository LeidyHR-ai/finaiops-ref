# Tag Quality — Plan 2 BRIEF (Métricas + UI principal)

**Status:** Brief para arrancar nueva sesión. NO es el plan formal — el primer paso de la sesión nueva es brainstorm corto de matices visuales pendientes + escribir el plan formal.

**Fecha:** 2026-05-31
**Plan anterior:** [Plan 1 Foundation](2026-05-30-tag-quality-plan-1-foundation.md) ✅ LIVE en prod desde 2026-05-31
**Spec maestro:** [Tag Quality redesign](../specs/2026-05-30-tag-quality-design.md)
**Memoria de estado vivo:** `project_tag_quality_plan1_live_state` (en `~/.claude/projects/.../memory/`)

---

## Objetivo de Plan 2

Activar las **métricas reales** del rediseño Tag Quality, reemplazando los KPIs viejos del feature actual.

| Entrega                                               | Detalle                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dos scores independientes en el sidebar y resumen** | `Calidad X%` + `Cobertura Y%`. NO compuesto. La filosofía del cliente es "calidad es calidad, cantidad es cantidad".                                                                                                                                                              |
| **Pestaña Cobertura con 3 sub-vistas**                | (1) Por tag específico (siempre disponible, no requiere contrato firmado) · (2) Matriz del contrato (todas las keys canónicas con su % en paralelo, requiere contrato firmado) · (3) Compliance (tabla cruzada cobertura ∩ calidad, requiere keys + values del contrato firmados) |
| **Pestaña Resumen rediseñada**                        | Las dos píldoras + sección "quick wins" (recursos con más $ sin tag canónico)                                                                                                                                                                                                     |

**Lo que NO entrega Plan 2:**

- Detección de hallazgos con Claude semántico (Plan 3).
- Sistema de silencios (Plan 4).
- Alertas en pestaña Novedades (Plan 5).
- Historia (Plan 6).
- Claude conversacional al firmar (Plan 7).
- Migración / retiro de las 5 sub-páginas Tag Quality viejas (Plan 8).

---

## Definiciones precisas (del spec maestro, recap)

### Calidad

```
Calidad = Σ($ con value canónico de key requerida) / Σ($ con key requerida presente y value no vacío)
```

- Si el denominador es 0 (cliente con 0% cobertura), mostrar `—` o "Sin datos para calcular". NO 0% ni 100%.
- "Value canónico" = matchea contra `tag_contract_values.value_name` para esa key, o `is_open_set=true` significa cualquier value cuenta.

### Cobertura

```
Cobertura = Σ($ con TODAS las keys requeridas presentes y value no vacío) / Σ($ total del tenant)
```

- ESTRICTO: si falta UNA key requerida, el recurso NO entra como cubierto.
- Value vacío `""` se trata como sin tag (igual que untagged).

### Por sub vs por tenant

Cada sub tiene Calidad/Cobertura calculadas con su contrato base (heredado o aflojado con `tag_contract_sub_overrides`). El score del tenant es promedio ponderado por costo de las subs.

### Score crudo vs con silenciados

Plan 4 introduce silencios. Por ahora **solo el score crudo** — no hay nada que silenciar todavía. La arquitectura debe permitir un segundo score "con silenciados aparte" cuando llegue Plan 4 sin refactor mayor.

---

## Conexión con Plan 1

- Leer el contrato vigente con `getActiveContract(tenantId)` de `apps/web/src/server/services/tag-contract.ts`.
- Leer data de Fabric: `silver_focus_cost` (con `Tags_json`) + `monthly_spend_by_tag`/`daily_spend_by_tag` para coverage por categoría/sub.
- Sin Claude: todo es SQL determinístico contra tablas existentes.

---

## Archivos a tocar / crear (estimado)

### Server

- `apps/web/src/server/services/tag-quality-metrics.ts` (NEW) — cómputo de Calidad y Cobertura por sub y agregado por tenant. Función principal: `getTagQualityMetrics(tenantId): Promise<{calidad: number | null, cobertura: number, bySub: ...}>`.
- `apps/web/src/lib/fabric/queries/tag-coverage.ts` (NEW) — SQL queries para los cómputos. Probable usar CTE para juntar `silver_focus_cost.Tags_json` con el contrato cargado en memoria.

### UI

- `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx` (REWRITE) — pestaña Resumen rediseñada. 2 píldoras + quick wins.
- `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` (REWRITE) — con las 3 sub-vistas. Patrón posible: tab interno o sub-rutas.
- `apps/web/src/components/layout/sidebar.tsx` o similar — agregar las 2 píldoras al sidebar lateral si aplica.

### Tests

- `apps/web/tests/unit/tag-quality-metrics.test.ts` — TDD del cómputo.
- `apps/web/tests/integration/tag-quality-flow.test.ts` (OPTIONAL) — E2E contra DB real.

---

## Decisiones abiertas para brainstorm corto al inicio de la nueva sesión

Estas necesitan tu input antes de escribir el plan formal. El brainstorm de Plan 2 debería ser breve porque el spec ya cubrió la filosofía — solo quedan matices visuales/UX:

1. **¿Las 2 píldoras del Resumen son ambas grandes lado a lado, o una principal grande y otra chica?** El spec dice "dos píldoras independientes" pero no fija jerarquía visual. Vos decidiste antes en brainstorm que no querés "una más importante" — pero ¿lateralmente o verticalmente?
2. **"Quick wins" en el Resumen** — ¿lista de top 5 recursos sin tag canónico (por $ descendente), top 5 _categorías de servicio_ sin tag canónico (por $ descendente), o ambas? El spec sugiere lo segundo.
3. **Matriz del contrato (sub-vista 2)** — ¿tabla pura, barras horizontales, ambas? ¿Una fila por key con su % Cobertura + % Calidad lado a lado, o una vista por métrica?
4. **Sub-rutas vs tabs internos** para las 3 sub-vistas de Coverage. ¿`/tag-quality/coverage/by-tag`, `/tag-quality/coverage/matrix`, `/tag-quality/coverage/compliance`, o un tab control client-side dentro de `/tag-quality/coverage`?
5. **Vista "Por tag específico"** — ¿el dropdown de keys lista solo las del contrato firmado, o todas las detectadas en silver? Recordá que esta vista funciona sin contrato.
6. **Sub breakdown** — Cada vista, ¿se muestra agregado al tenant + drilldown por sub, o filtros de sub?
7. **Reusar la `/overview` actual o crearla nueva**. Hoy `overview/page.tsx` existe con la lógica vieja. ¿Reescribimos in-place o creamos `/tag-quality/resumen` nueva y dejamos `/overview` legacy?

Para cada uno, en la nueva sesión el flujo es: brainstorm corto (~5-10 intercambios) → confirmar decisiones → escribir el plan formal con 12-15 tareas TDD → ejecutar subagent-driven → PR → deploy.

---

## Audit findings que la nueva sesión debe contemplar

1. **Drizzle bookkeeping desincronizado.** Hoy `drizzle.__drizzle_migrations` está vacío en prod (las migrations 0002-0006 se aplicaron via script tsx). Si Plan 2 agrega nuevas migrations (probable que no, pero check), tiene que sincronizar el bookkeeping primero. Ver memoria `feedback_drizzle_kit_migrate_silent_fail`. Approach: insertar las entries con sus SHA256 hashes, O documentar como "use script tsx" permanente.

2. **Contrato vivo en TI724 con values rotos.** Versión 1 firmada por el cliente con `Owner` sin values utilizables (bug pre-hotfix). El cliente todavía no firmó v2. Plan 2 debe MANEJAR este caso: si una key del contrato tiene 0 values utilizables, ¿cómo se calcula Calidad sobre esa key? Propuesta: tratarla como `is_open_set=true` defensivamente y emitir un warning visible. Decidir en el brainstorm.

3. **Sub-páginas viejas siguen vivas** (consistency, alignment, trends, plan-ai). NO retirar todavía — Plan 8 las migra. Por ahora `/tag-quality/overview` y `/tag-quality/coverage` se rediseñan, las otras 3 quedan intactas.

4. **Pretier formatting**: el repo tiene CI strict para `pnpm format:check`. Plan 1 ya fixed 3 archivos pre-existentes. Plan 2 debe asegurarse de pasar prettier (lint-staged corre en commit local).

5. **Pre-existing `instrumentation.ts` warning** en build de Next.js que no es bloqueante — pre-existing al rediseño. Ignorar.

6. **MFA del az CLI** expira ~cada 8h. Si la sesión nueva necesita operaciones Azure y MFA expiró, el user tiene que correr `az login --tenant 0794e87e-5c66-4a45-a83d-6c775a893785 --scope https://management.core.windows.net//.default` interactivamente.

---

## Prompt template para arrancar la nueva sesión

Copy-paste esto en una sesión Claude Code nueva, en el path del repo (`~/FinAiOps`):

```
Vamos con Plan 2 de Tag Quality del rediseño en curso (sesión bstagquallity ya cerrada Plan 1+1.5 que está LIVE en prod).

Antes de cualquier acción, leé en orden:
1. La memoria project_tag_quality_plan1_live_state — estado vivo en prod.
2. El brief: docs/superpowers/plans/2026-05-31-tag-quality-plan-2-brief.md
3. El spec maestro: docs/superpowers/specs/2026-05-30-tag-quality-design.md (sección Métricas y scores + sección Pestañas Cobertura).

Después de leer, hacé un brainstorm CORTO conmigo (~5-10 intercambios) para cerrar los 7 matices visuales/UX abiertos listados en el brief sección "Decisiones abiertas". Cuando los cierres, escribí el plan formal en docs/superpowers/plans/2026-05-31-tag-quality-plan-2.md (12-15 tareas TDD) y arrancá ejecución subagent-driven en worktree aislado, sin pedirme confirmación entre tareas.

Antes de Tasks que toquen prod (migrations, infra azure), avísame para validar.

Memorias relevantes que tenés en el index:
- feedback_tag_quality_canonical_stability
- project_finops_mcp_integration_scope
- project_tag_curator_external_product
- feedback_no_stdout_leak_for_creds (CRÍTICO para credentials)
- feedback_drizzle_kit_migrate_silent_fail
- feedback_prod_postgres_firewall_workflow
- project_tag_quality_plan1_live_state
- feedback_finaiops_brand_only (no traer Numerario)
- feedback_user_communication_style (no soy programador, tie everything to lo que veo)
- user_finops_thesis_unit_cost (cost-weighted siempre)

Sin Claude/Anthropic en Plan 2 — eso es Plan 3 (nightly batch) o Plan 7 (conversacional). Cobertura y Calidad básicas son SQL puro contra el contrato firmado y silver_focus_cost.
```

---

## Roadmap completo (recordatorio)

| Plan                                | Status                | Entrega                                                  |
| ----------------------------------- | --------------------- | -------------------------------------------------------- |
| 1 — Foundation + contrato básico    | ✅ LIVE 2026-05-31    | Schema + servicios + wizard + API + Blob                 |
| 1.5a — Hotfix validación wizard     | ✅ LIVE 2026-05-31    | Validación client+server, mejor empty-state              |
| 1.5b — Scan de tags detectados      | ✅ LIVE 2026-05-31    | Lista de tag_keys reales en el wizard con click-to-add   |
| **2 — Métricas + UI principal**     | **NEXT (este brief)** | Calidad/Cobertura + Resumen + Cobertura con 3 sub-vistas |
| 3 — Claude nightly batch            | Pending               | Detección semántica de hallazgos + razón en español      |
| 4 — Silencios unificados            | Pending               | Sistema único para diferir decisiones                    |
| 5 — Alertas (Novedades)             | Pending               | Etiqueta nueva + canónica inactiva                       |
| 6 — Historia                        | Pending               | Timeline auditable por key/value                         |
| 7 — Claude conversacional al firmar | Pending               | Onboarding asistido con brainstorming sutil              |
| 8 — Migración del feature viejo     | Pending               | Retirar 5 sub-páginas legacy, redirects, comms           |
