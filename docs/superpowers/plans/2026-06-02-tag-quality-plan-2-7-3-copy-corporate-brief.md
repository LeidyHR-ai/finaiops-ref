# Plan 2.7.3 BRIEF — Copy corporativo (sweep voseo argentino → neutro)

**Fecha:** 2026-06-02
**Plan anterior:** [Plan 2.7.2 + fix pill grande](2026-06-01-tag-quality-plan-2-7-2-hotfix.md) ✅ LIVE (commit `c4e4a79`)
**Tipo:** Sweep de copy en UI. Sin lógica, sin DB, sin Anthropic.

## Bug

El copy del feature Tag Quality / Analítica de Tags usa voseo argentino informal ("Explorá", "Elegí", "Firmá", "Tu contrato") porque se copió del wizard original sin pasar por filtro corporativo. El producto es **comercial brief-grade** (memoria `project_finaiops_commercial`) — el copy debe ser neutro/formal.

## Reglas del rebranding

| Antes (voseo)              | Después (neutro/formal)                                                       |
| -------------------------- | ----------------------------------------------------------------------------- |
| Explorá, Vé, Verá          | Explore, Vea (impersonal) o "Explora" (sin tilde, tuteo)                      |
| Elegí, Eligí               | Seleccione, Elija                                                             |
| Firmá                      | Firme                                                                         |
| Marcá, Marca               | Marque                                                                        |
| Reabrí, Reabra             | Reabra                                                                        |
| Andá                       | Vaya / Ir a                                                                   |
| Hacé                       | Haga / Realice                                                                |
| Pasá                       | Pase                                                                          |
| Decime, Decímelo           | Indique (o eliminar diálogo conversacional si aplica)                         |
| "tu contrato", "tu tenant" | "el contrato del tenant", "su contrato" — preferir impersonal cuando se pueda |
| Emojis casuales (⚠ ✓ ✕)    | Mantener los técnicos que aportan claridad visual                             |

**Mantener sin cambio**: términos FinOps técnicos (Cobertura, Calidad, Compliance, Drift, etc.), Spanglish técnico ("Tag Quality Score", "Quick wins", "$ untagged"), labels de UI corporativa ya neutros.

**Idioma destino**: español neutro (no voseo). Tuteo aceptable si queda más natural; impersonal preferido.

## Archivos a tocar (estimado)

Sweep por archivos de UI con strings al usuario. La sesión nueva debe **grepear voseo conjugado** primero para enumerar exactamente:

```bash
grep -rEn '\b(Explorá|Elegí|Firmá|Marcá|Reabrí|Decime|Andá|Hacé|Verificá|Confirmá)\b' apps/web/src/app apps/web/src/components | head -50
```

Probable lista:

- `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` (subtítulo).
- `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx` (help text).
- `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`.
- `apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx` (banner sin contrato + CTA).
- `apps/web/src/app/(dashboard)/tag-quality/contract/edit/page.tsx` (wizard headers).
- `apps/web/src/components/tag-quality/contract-wizard.tsx` (placeholders, errores, botones).
- `apps/web/src/components/tag-quality/sub-override-form.tsx`.
- `apps/web/src/components/tag-quality/contract-warning-banner.tsx`.
- `apps/web/src/components/tag-quality/quality-coverage-pills.tsx`.
- `apps/web/src/components/tag-quality/quick-wins-table.tsx` (si tiene CTAs).
- Errores y validaciones de API routes que vuelven al UI: `/api/tag-contract/sign`, `/api/tag-contract/sub-override`.

## Smoke test post-deploy

Recorrer 4 pantallas y verificar que NO aparece voseo:

1. `/tag-quality/overview` — pill, banner, quick wins, CTA "Ver todo en Cobertura".
2. `/tag-quality/coverage` — subtítulo, drill-down dropdown, cards.
3. `/tag-quality/contract` — banner sin contrato, header, tabla, CTA "Reabrir contrato".
4. `/tag-quality/contract/edit` — wizard completo (agregar key, checkboxes, submit, errores).

## Prompt template

```
Vamos con Plan 2.7.3 — sweep de copy corporativo. Reemplazar voseo argentino ("Explorá", "Elegí", "Firmá", "Decímelo", "tu contrato") por español neutro/impersonal en todo el feature Tag Quality / Analítica de Tags.

Antes de cualquier acción, leé:
1. La memoria project_tag_quality_live_state.
2. El brief: docs/superpowers/plans/2026-06-02-tag-quality-plan-2-7-3-copy-corporate-brief.md
3. La memoria project_finaiops_commercial (producto comercial, brief-grade).

NO hay decisiones de diseño abiertas — el brief tiene la tabla de reemplazos. Pasos directos:

1. Grep el codebase para enumerar todos los voseos en archivos UI.
2. Escribí plan TDD breve en docs/superpowers/plans/2026-06-02-tag-quality-plan-2-7-3.md (~4-5 tareas).
3. Push origin main ANTES de EnterWorktree.
4. Ejecución subagent-driven en worktree aislado.
5. PR + merge + deploy + smoke (recorrer 4 pantallas verificando que NO aparece voseo).

Sin lógica nueva, sin DB, sin Anthropic. Solo copy.

MANTENER sin cambio: términos FinOps técnicos (Cobertura, Calidad, Compliance, etc.), labels de UI ya neutros.

Memorias críticas:
- feedback_worktree_baseref_local_commits_lost
- feedback_user_communication_style
- project_finaiops_commercial
- project_tag_quality_live_state
```
