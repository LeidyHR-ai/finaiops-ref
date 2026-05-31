# Tag Quality — Plan 2.6 Hotfix BRIEF (re-modelar Calidad)

**Status:** Brief para arrancar nueva sesión subagent-driven. NO es el plan formal — la nueva sesión hace brainstorm corto + escribe plan TDD.

**Fecha:** 2026-05-31
**Plan anterior:** [Plan 2.5 Hotfix](2026-05-31-tag-quality-plan-2-5-hotfix-brief.md) ✅ LIVE 2026-05-31 (commit `7cdf95e`)
**Spec maestro:** [Tag Quality redesign](../specs/2026-05-30-tag-quality-design.md) — **REQUIERE ACTUALIZACIÓN** en este plan (ver más abajo).

---

## Qué pasó: agujero conceptual en el spec actual

Post-validación del Plan 2.5, el cliente reportó "Calidad 100% en todas las etiquetas, eso está mal". Tras conversación de re-modelado:

- El cliente nos corrigió: lo que el spec actual define como "Calidad" **NO es calidad — es Compliance-de-values**. Es de forma (¿el value match el contrato?), no de fondo.
- **Calidad real**, lo que el cliente pidió desde el brainstorm original de bstagquality: **dispersión de keys conceptualmente equivalentes**. Si tu entorno tiene `APP=...`, `App=...`, `Application=...` apuntando al mismo concepto, eso es falta de calidad — sin importar qué value pongan.

Cita textual del cliente:

> "calidad en función del key, no del value debería medirse diferente. Ejemplo si tienes APP=, App=, Application=, tu entorno no tiene calidad, tiene keys dispersos, es de fondo no de forma."

El spec maestro tiene este agujero. Plan 2 + Plan 2.5 implementaron Calidad mal-modelada. Plan 2.6 re-modela.

---

## El nuevo modelo de Calidad

| Concepto                        | Spec actual (mal)                                   | Nuevo modelo (correcto)                                                                                                         |
| ------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Cobertura**                   | % del costo con TODAS las keys requeridas presentes | ✅ Sigue igual                                                                                                                  |
| **Calidad**                     | % del costo con value aceptable según contrato      | ❌ Reemplazado                                                                                                                  |
| **NUEVO: Calidad**              | —                                                   | **% del costo en keys con consistencia ortográfica/semántica perfecta** (dispersión de variantes que apuntan al mismo concepto) |
| **NUEVO: Compliance-de-values** | —                                                   | Lo que el spec actual llama "Calidad" se renombra a Compliance (sub-componente secundario, NO el score principal)               |

### Cómo se mide la nueva Calidad — Nivel 1 (sin Anthropic, este Plan 2.6)

Algoritmo determinístico, sin Anthropic:

1. **Normalizar** cada tag*key del silver: lowercase + remove separadores (`*`, `-`, `.`, espacios).
2. **Agrupar** por normalización. Ejemplo: `Application_Service`, `application_service`, `APP_SERVICE`, `appservice` → todas se normalizan a `applicationservice` → mismo cluster.
3. **Por cada cluster con >1 variante**:
   - La variante con mayor costo agregado en monthly_spend_by_tag es la "dominante".
   - Las otras variantes son "dispersión".
4. **Score**: `Calidad-key = 1 - ($dispersión / $total con cualquier variante de ese concepto)`.

Agregado por todos los conceptos (clusters) detectados:

- Promedio simple por cluster (cada cluster cuenta igual independiente del tamaño $) — o ponderado por costo, decidir en brainstorm.

### Cómo se mide Nivel 2 — Plan 3, con Anthropic

Lo mismo pero agrupando semánticamente:

- `Environment ≈ AMBIENTE ≈ env ≈ Stage` → mismo cluster.
- Plan 3 introduce Anthropic nightly que recibe la lista de keys-residuales-post-nivel-1 y los agrupa por concepto semántico.

Plan 3 hereda toda la infraestructura del Plan 2.6 (algoritmo de cluster + métrica). Solo expande la detección.

---

## Los fixes en Plan 2.6

### Fix 1 — Reemplazar el motor de Calidad

**Archivos esperados:**

- `apps/web/src/lib/fabric/queries/tag-coverage.ts` — nueva query que devuelve por tag_key (en silver, no solo las del contrato) `total_cost`. La lógica de "canonical match" actual queda para Compliance, NO para Calidad.
- `apps/web/src/lib/tag-quality/key-clustering.ts` (NEW) — función pura `clusterKeysByOrthography(keys: Array<{name, cost}>): KeyCluster[]` que normaliza y agrupa.
- `apps/web/src/server/services/tag-quality-metrics.ts` — refactor de `aggregateMetrics`:
  - Calidad ahora = cómputo basado en clusters.
  - Compliance-de-values pasa a ser sub-métrica secundaria (puede mantenerse en `byKey[k].complianceValues` o similar; el campo `calidad` actual se renombra).

### Fix 2 — UI

- **Resumen** (`overview/page.tsx` + `quality-coverage-pills.tsx`): la pill "Calidad" ahora muestra el score del nuevo modelo. Si todos los clusters tienen 1 sola variante (consistencia perfecta), Calidad = 100% y es real.
- **Cobertura matriz** (`coverage/page.tsx ?view=matrix` + `matrix-view.tsx`): la columna "Calidad" por key ya no aplica con el sentido viejo. **Reemplazar por columna "Cluster" + indicador de dispersión** (ej. `Application_Service +2 variantes`).
- **NUEVO: Vista de dispersión** — nueva pestaña o componente en `/coverage?view=dispersion` (o como sub-tab) que lista los clusters detectados:

  ```
  Cluster "Application_Service" (3 variantes)
  ├─ Application_Service     $12.000  ← dominante
  ├─ application_service     $850     ← dispersión
  └─ APPLICATION_SERVICE     $120     ← dispersión

  Cluster "Environment" (1 variante) ✓ perfecta
  ├─ Environment             $8.000
  ```

### Fix 3 — Compliance-de-values como sub-métrica

- Mantener el cómputo viejo pero **renombrarlo en código** a `complianceValues` (no `calidad`).
- En UI: NO mostrarlo como pill principal. Puede ir en la matriz como columna chiquita o en el detalle de cada key. Decidir en brainstorm.

### Fix 4 — Actualizar spec maestro

**Importante**: el spec `docs/superpowers/specs/2026-05-30-tag-quality-design.md` tiene definiciones incorrectas de Calidad. La sesión Plan 2.6 debe **actualizar la sección "Métricas y scores" del spec** con el nuevo modelo:

- Calidad = dispersión de keys (nuevo).
- Compliance-de-values = lo que antes era "Calidad" (renombrado).
- Mantener la regla del denominador = 0 → mostrar `—` (sigue válido).

El spec es el contrato comercial del feature — vale corregirlo antes de codear.

---

## Decisiones abiertas para brainstorm corto en la sesión nueva

3-5 intercambios máximo con el cliente:

1. **Fórmula exacta de Calidad por cluster**: `1 - $dispersión / $total` o `$dominante / $total` (son lo mismo matemáticamente). Confirmar que el cliente lee bien la métrica.
2. **Agregado de Calidad por tenant**: promedio simple por cluster, o ponderado por costo del cluster.
3. **Nombre comercial de la nueva métrica**: ¿`Calidad` (limpio) o `Calidad ortográfica` (más explícito y deja espacio para "Calidad semántica" Plan 3)?
4. **Compliance-de-values en UI**: ¿desaparece, queda en un sub-componente chico, o se mantiene como pill secundaria?
5. **Vista de dispersión**: ¿sub-tab nueva en Cobertura, sección en Resumen, página propia, o solo en la matriz?
6. **Acción del cliente**: cuando ve un cluster con dispersión, ¿qué le ofrece el feature? Hoy nada — Plan 3 con Anthropic agregará "propuesta canonical en español". Plan 2.6 solo muestra la realidad.

---

## Audit findings

1. **Cliente actual (TI724) tiene contrato v2** (o vN cuando lea esta sesión nueva). Sus keys están probablemente en modo "Values libres" → Compliance-de-values trivial 100%. Pero la nueva Calidad-de-keys SÍ va a medir dispersión real (porque silver tiene variantes ortográficas que no están en el contrato declarado). El cliente probablemente verá Calidad <100% en Plan 2.6 — eso es **el comportamiento correcto**.

2. **Spec maestro tiene el modelo incorrecto.** Plan 2.6 debe actualizarlo en commit con el código.

3. **Memorias relevantes:**
   - `feedback_tag_quality_canonical_stability` — sigue siendo correcta. Habla de canonicals para clusters (que es exactamente lo que el nuevo modelo introduce).
   - `project_tag_quality_live_state` — necesita update al final de Plan 2.6 con el nuevo modelo + cambios introducidos.
   - `feedback_finaiops_brand_only` — el cliente confirmó: **olvidar Numerario, va a deprecar pronto**. El brand actual es FinAiOps puro. Esta memoria debe actualizarse para que las futuras sesiones no traigan Numerario ni siquiera como "marca pausada".

4. **Anthropic API ya vive en FinAiOps** (chat tools `run-focus-query` + `propose-chart`). Plan 3 reusa esa infra. NO inaugura — extiende. Esto vale para el contexto que va a Plan 3.

5. **Drizzle bookkeeping desincronizado** sigue como deuda Plan 1. Plan 2.6 es read-only sin migrations → no impacta.

6. **MFA del az CLI** expira ~cada 8h. Si Plan 2.6 hace E2E test contra prod, refresh.

7. **Push antes de worktree** — lección Plan 1, ver memoria `feedback_worktree_baseref_local_commits_lost`.

---

## Prompt template para arrancar la nueva sesión

Copy-paste en sesión nueva, parada en `~/FinAiOps`:

```
Vamos con Plan 2.6 de Tag Quality. Es un re-modelado conceptual del concepto "Calidad" — Plan 2 + 2.5 implementaron Calidad como Compliance-de-values, lo cual el cliente nos corrigió: la Calidad real es dispersión de keys, no validación de values.

Antes de cualquier acción, leé en orden:
1. La memoria project_tag_quality_live_state (estado vivo).
2. El brief: docs/superpowers/plans/2026-05-31-tag-quality-plan-2-6-recoceptualize-calidad-brief.md
3. La sección "Métricas y scores" del spec maestro docs/superpowers/specs/2026-05-30-tag-quality-design.md (vas a actualizarla en este plan).

Después de leer, brainstorm CORTO conmigo (3-5 intercambios) para confirmar los 6 matices abiertos del brief (fórmula, agregado, nombre comercial, sub-métrica Compliance, vista dispersión, acción del cliente). Cuando confirmes:

1. Actualizá el spec maestro con el nuevo modelo de Calidad.
2. Escribí plan TDD en docs/superpowers/plans/2026-05-31-tag-quality-plan-2-6.md (~8-10 tareas).
3. Push origin main ANTES de EnterWorktree (lección Plan 1).
4. Ejecución subagent-driven en worktree aislado, sin pausar entre tareas mecánicas.

Memorias críticas:
- feedback_no_stdout_leak_for_creds
- feedback_worktree_baseref_local_commits_lost
- feedback_user_communication_style (no soy programador, tie everything to UI)
- project_tag_quality_live_state
- feedback_tag_quality_canonical_stability
- feedback_finaiops_brand_only (Numerario deprecado, NO traer ni como pausada)

Sin Anthropic en Plan 2.6 — Calidad nivel 1 (case/separadores) es algorítmica determinística. Plan 3 extiende a nivel 2 (semántica) con Anthropic nightly batch.
```

---

## Roadmap actualizado

| Plan                                          | Status                | Entrega                                                                               |
| --------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------- |
| 1 — Foundation                                | ✅ LIVE               | Schema + contrato + blob + wizard                                                     |
| 1.5 — Validación wizard + scan detected tags  | ✅ LIVE               | Defense in depth + click-to-add                                                       |
| 2 — Métricas + UI (concepto inicial, parcial) | ✅ LIVE               | Calidad mal-modelada (será corregida en 2.6)                                          |
| 2.5 — Hotfix bugs Plan 2                      | ✅ LIVE               | Denom=0 + by-tag + sub filter + Consistencia dropdown                                 |
| **2.6 — Re-modelar Calidad**                  | **NEXT (este brief)** | Calidad = dispersión de keys (nivel 1, ortográfico). Spec maestro actualizado.        |
| 3 — Anthropic nightly + Calidad nivel 2       | Pending               | Detección semántica de clusters + razón en español. Reusa infra del chat de FinAiOps. |
| 4 — Silencios unificados                      | Pending               |                                                                                       |
| 5 — Alertas (Novedades)                       | Pending               |                                                                                       |
| 6 — Historia                                  | Pending               |                                                                                       |
| 7 — Anthropic conversacional al firmar        | Pending               |                                                                                       |
| 8 — Migración del feature viejo               | Pending               |                                                                                       |
