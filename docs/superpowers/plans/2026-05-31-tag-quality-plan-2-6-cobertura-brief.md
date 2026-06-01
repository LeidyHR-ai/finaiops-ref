# Tag Quality — Plan 2.6 BRIEF (Cobertura re-modelada)

**Status:** Brief para arrancar nueva sesión subagent-driven. NO es el plan formal — la sesión nueva hace brainstorm corto + escribe plan TDD.

**Fecha:** 2026-05-31
**Plan anterior:** [Plan 2.5 Hotfix](2026-05-31-tag-quality-plan-2-5-hotfix-brief.md) ✅ LIVE (commit `7cdf95e`)
**Spec maestro:** [Tag Quality redesign](../specs/2026-05-30-tag-quality-design.md) — **REQUIERE ACTUALIZACIÓN** en este plan (sección Métricas y scores → Cobertura).

> **Disciplina de foco**: este plan cubre **SOLO Cobertura**. Calidad-key y Calidad-value se difieren a Plan 2.7 y Plan 2.8 respectivamente. NO mezclar.

---

## Qué pasó — re-modelo conceptual de Cobertura

Post-validación de Plan 2.5, el cliente nos pidió un re-modelo conceptual del feature. La sesión bstagquality+orch sintetizó con el cliente un **modelo 2x2** (Cobertura × Calidad, cada una con niveles KEY y VALUE), y se decidió ejecutar **un sub-plan por celda**:

| Métrica       | Nivel KEY                                   | Nivel VALUE                                                                                  |
| ------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Cobertura** | **Plan 2.6 (este)**                         | Plan 2.8 (futuro) — distribución de costos `Env=prod 40%, dev 30%, qa 30%`, NO un porcentaje |
| **Calidad**   | Plan 2.7 (próximo) — dispersión ortográfica | Plan futuro con Anthropic — cualitativo, contra contrato                                     |

Lo que el spec actual llama "Calidad" (Compliance-de-values, match contra catálogo) **no es ni Calidad ni Cobertura**. Queda como métrica secundaria, no visible en pantalla principal.

---

## El modelo de Cobertura cerrado en brainstorm

Decisiones del cliente (sesión bstagquality+orch):

1. **Definición de Cobertura-key (una sola key)**: `% del costo donde esa key está presente con value no vacío`. Sin importar firma del contrato (la métrica funciona con cualquier key detectada en silver).
2. **Cobertura agregada del contrato** (cuando hay contrato firmado): **promedio simple** de Cobertura-key de las N keys requeridas del contrato. Cada key cuenta igual independiente del costo. Ejemplo: contrato con 3 keys requeridas (Env 90%, App 50%, CC 20%) → Cobertura del contrato = (90+50+20)/3 = 53.3%.
3. **Filtro sub**: aplicable a cualquier cómputo, recalcula los números al contexto de esa sub.
4. **Default al entrar a la pantalla**:
   - **Con contrato firmado**: pill arriba muestra el **agregado del contrato firmado** ("Cobertura del contrato 78%"), drill-down disponible para explorar key por key.
   - **Sin contrato firmado**: banner "Firmá tu contrato para métricas estratégicas" + pre-selección automática de la key con **mayor costo** detectada en silver (proxy exploratorio). Pill muestra Cobertura de esa key.
5. **UX shape**: explorador (dropdown de key + filtro sub → pill grande con el número). NO matriz horizontal listando todas las keys.
6. **Ubicación en la UI**: reemplaza la pestaña actual `/tag-quality/coverage`. Eventualmente puede consolidarse con `/overview` pero eso es decisión separada.

### Cambio importante respecto a Plan 2

- **Plan 2 hoy implementa Cobertura del contrato con AND lógico estricto** (un recurso cuenta como cubierto si tiene TODAS las keys requeridas). Esto es A1 en la conversación previa.
- **Plan 2.6 cambia a promedio simple** (A2). Es **refactor**, no solo extensión: la fórmula cambia.

---

## Los fixes en Plan 2.6 (solo Cobertura)

### Fix 1 — Refactor `getTagQualityMetrics` Cobertura

**Archivos esperados:**

- `apps/web/src/lib/fabric/queries/tag-coverage.ts` — la query debe devolver Cobertura-key INDEPENDIENTE por cada key. Hoy el SQL devuelve `cost_covered` que es el AND estricto. Cambiar a: por cada key requerida, devolver `cost_present_<keyName>`. La agregación a "Cobertura del contrato" pasa a TS, no SQL.
- `apps/web/src/server/services/tag-quality-metrics.ts`:
  - `aggregateMetrics.cobertura` ahora = promedio simple de `byKey[k].cobertura` para keys con `isRequired===true`.
  - **`bySub.cobertura` también cambia a promedio simple** (coherente con el agregado del tenant: mismo cálculo, distinto scope). Eliminar el cálculo `totalCovered = sum(bySub.cobertura * costMonth)` actual.
  - `byKey[k].cobertura` queda igual conceptualmente (% del costo con esa key presente), pero ahora es la unidad básica del promedio.

### Fix 2 — UI explorador

- **`apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`** — refactor mayor:
  - Reemplazar la lógica actual de tabs (`view=by-tag/matrix/compliance`) por **un explorador único**.
  - Estado A (con contrato): pill arriba muestra Cobertura del contrato + dropdown debajo para drill-down por key.
  - Estado B (sin contrato): banner + dropdown con key preseleccionada a la de más costo + pill con esa Cobertura.
  - Filtro sub aplicable en ambos estados.
- **`apps/web/src/components/tag-quality/coverage-tabs.tsx`** — probable deprecación o refactor mayor. El nuevo modelo no tiene 3 sub-vistas sino una sola.
- **`apps/web/src/components/tag-quality/coverage-key-dropdown.tsx`** — sigue usándose para el dropdown pero ya no condiciona "qué vista". Adaptar.

### Fix 3 — Pestaña Resumen `/tag-quality/overview`

- Hoy muestra dos píldoras (Calidad + Cobertura) más quick wins.
- En Plan 2.6:
  - **Pill Cobertura**: usar la nueva fórmula (promedio simple).
  - **Pill Calidad**: **reemplazar el número actual por un placeholder "Próximamente"** (o ícono + tooltip "Disponible en próxima entrega"). El cómputo actual (Compliance-de-values mal-modelado) genera confusión — más honesto ocultarlo hasta que Plan 2.7 implemente Calidad-key real.

### Fix 4 — Actualizar spec maestro

`docs/superpowers/specs/2026-05-30-tag-quality-design.md` — sección **Métricas y scores → Cobertura**:

- Mantener la definición de Cobertura-key (% del costo con la key presente).
- Cambiar la fórmula del agregado: de AND estricto a promedio simple.
- Agregar el matiz "con contrato → agregado; sin contrato → key de más costo + nudge".
- NO tocar la sección de Calidad — esa la actualiza Plan 2.7.

### Fix 5 — Tests

- Refactor de `apps/web/tests/unit/tag-quality-metrics.test.ts` — el caso "Cobertura del contrato" debe usar nueva fórmula. Casos:
  - 1 key requerida 80% → Cobertura agregada = 80%.
  - 2 keys requeridas 90% + 50% → Cobertura agregada = 70%.
  - 0 keys requeridas → Cobertura agregada = null (o 0, decidir).
  - Filtro sub aplicado correctamente.
- E2E test contra DB real (opcional via script tsx) — verificar contra contrato real TI724.

---

## Decisiones cerradas (todas ya resueltas con el cliente)

| #   | Tema                             | Decisión                                                                                   |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| 1   | `bySub.cobertura`                | **Promedio simple por sub** (mismo cálculo que el agregado del tenant, distinto scope).    |
| 2   | Pill Calidad del Resumen         | **Reemplazar por placeholder "Próximamente"** mientras Plan 2.7 no implemente Calidad-key. |
| 3   | Nombre de la pestaña `/coverage` | **Se mantiene** (no vale el churn de redirects).                                           |

NO quedan decisiones abiertas. La sesión nueva puede saltar directo a actualizar el spec maestro y escribir el plan TDD.

---

## Audit findings

1. **Sólo Cobertura en este plan.** Calidad-key (Plan 2.7) y Calidad-value (futuro) NO entran. Si la sesión nueva siente la tentación de "ya que estamos toco Calidad", **frenar y diferir**.

2. **Cliente actual (TI724) tiene contrato vigente** (Owner v1 con values rotos del Plan 1.5b, o v2+ si el cliente firmó antes de la sesión Plan 2.6). El nuevo cálculo de Cobertura agregada va a dar un número distinto al actual — esperable. Validar visualmente post-deploy.

3. **Plan 2 cambia su semántica** al deploy de 2.6. Los KPIs que hoy muestra van a cambiar. Anotar en STATE.md.

4. **Memorias relevantes**: `project_tag_quality_live_state` debe actualizarse al final (sesión Plan 2.6) reflejando el nuevo modelo.

5. **Drizzle bookkeeping desincronizado** sigue como deuda Plan 1, no aplica a Plan 2.6 (read-only).

6. **MFA del az CLI** expira ~cada 8h.

7. **Push antes de worktree** — memoria `feedback_worktree_baseref_local_commits_lost`.

---

## Prompt template para arrancar la nueva sesión

Copy-paste en sesión nueva, parada en `~/FinAiOps`:

```
Vamos con Plan 2.6 de Tag Quality — re-modelar SOLO Cobertura. Calidad queda para Plan 2.7 después de deploy.

Antes de cualquier acción, leé en orden:
1. La memoria project_tag_quality_live_state.
2. El brief: docs/superpowers/plans/2026-05-31-tag-quality-plan-2-6-cobertura-brief.md
3. Sección "Métricas y scores → Cobertura" del spec maestro docs/superpowers/specs/2026-05-30-tag-quality-design.md (vas a actualizarla).

TODAS las decisiones de diseño están cerradas en el brief — sección "Decisiones cerradas". NO abrir brainstorm con el cliente. Si encontrás algo genuinamente ambiguo en la implementación (no en el diseño), preguntá puntual; si es solo refinamiento técnico, decidí vos y documentá en el plan TDD.

Pasos directos:

1. Actualizá la sección "Métricas y scores → Cobertura" del spec maestro con el nuevo modelo (promedio simple para tenant y por sub, default con/sin contrato, explorador con drill-down, pill Calidad como "Próximamente").
2. Escribí plan TDD en docs/superpowers/plans/2026-05-31-tag-quality-plan-2-6.md (~6-8 tareas).
3. Push origin main ANTES de EnterWorktree (lección Plan 1).
4. Ejecución subagent-driven en worktree aislado, sin pausar entre tareas mecánicas.
5. PR + merge + deploy + cleanup del worktree + actualización de project_tag_quality_live_state.

NO TOCAR Calidad en este sprint. Si te tentás "ya que estoy" → frenar y diferir a Plan 2.7. La disciplina es: cerrar Cobertura primero, validar deploy con el cliente, después abrir Calidad.

Memorias críticas:
- feedback_no_stdout_leak_for_creds
- feedback_worktree_baseref_local_commits_lost
- feedback_user_communication_style
- project_tag_quality_live_state
- feedback_finaiops_brand_only (Numerario deprecado)

Sin Anthropic en Plan 2.6 — algoritmo SQL/TS puro.
```

---

## Roadmap actualizado

| Plan                                    | Status                | Entrega                                                                               |
| --------------------------------------- | --------------------- | ------------------------------------------------------------------------------------- |
| 1 — Foundation                          | ✅ LIVE               | Schema + contrato + blob + wizard                                                     |
| 1.5 — Validación + scan detected        | ✅ LIVE               | Defense in depth + click-to-add                                                       |
| 2 — Métricas + UI (concepto inicial)    | ✅ LIVE               | Calidad mal-modelada, Cobertura con AND estricto                                      |
| 2.5 — Hotfix bugs Plan 2                | ✅ LIVE               | Denom=0 + by-tag + sub filter + Consistencia dropdown                                 |
| **2.6 — Cobertura re-modelada**         | **NEXT (este brief)** | Promedio simple + explorador + estados con/sin contrato. SOLO Cobertura.              |
| 2.7 — Calidad-key                       | Pending               | Dispersión ortográfica de keys conceptualmente equivalentes. Algorítmico.             |
| 2.8 — Cobertura-value                   | Pending               | Distribución de costos por value dentro de la key. Visualización.                     |
| 3 — Anthropic nightly + Calidad nivel 2 | Pending               | Detección semántica de clusters + razón en español. Reusa infra del chat de FinAiOps. |
| 4 — Silencios                           | Pending               |                                                                                       |
| 5 — Alertas                             | Pending               |                                                                                       |
| 6 — Historia                            | Pending               |                                                                                       |
| 7 — Anthropic conversacional al firmar  | Pending               |                                                                                       |
| 8 — Migración del feature viejo         | Pending               |                                                                                       |
