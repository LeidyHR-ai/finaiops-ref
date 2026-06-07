# Tag Analytics — Sprint 4 Design Spec (M41-M48 copy + GUIDs sweep)

**Fecha:** 2026-06-06
**Origen:** Auditoría Tag Analytics 2026-06-06 (workflow `wf_f2eb9239-e7e`), cluster Sprint 4 del backlog: M41 + M42 + M43 + M46 + M47 + M48 (M44 + M45 ya cerrados colateralmente en oleadas previas).
**Framework:** /impeccable shape (strict invocation, second time en esta sesión).
**Status:** Brief aprobado por usuario, esperando review humano del spec antes de handoff a `/impeccable craft`.

---

## 1. Feature Summary

Sprint 4 normaliza el copy de Tag Analytics para audiencia comercial (CFO + Eng leader + FinOps lead, ninguno programador). Unifica "key/keys/Tag clave" → "etiqueta", "value/values" → "valor/valores", reescribe subtítulos con jerga estadística ("Promedio simple sobre las keys requeridas con values declarados") en términos de negocio, elimina labels Frankenstein ("Cobertura-key") y resuelve M48 (GUID raw de subscripción en `/contract` lista de excepciones → lookup name desde rawSubs ya cargado en page). "tenant" y "workspace de Fabric" se preservan por decisión explícita del usuario (audiencia los conoce y son términos canonical de Azure/multi-tenant).

## 2. Primary User Action

Sin cambio operacional. El usuario hace lo mismo que antes: navega, firma contrato, crea excepciones, explora cobertura. La diferencia es de percepción: copy uniforme sin mezclas EN/ES, nombres legibles de subscripción en `/contract`, jerga estadística reemplazada por frases de negocio.

## 3. Design Direction

Heredado de Wave 2, sin overrides task-específicos:

- **Color strategy:** Restrained.
- **Theme scene:** _FinOps lead 9:15 AM monitor 27", luz natural plena, 5 min antes del review con CFO._ Light default, dark peer.
- **Anchor references:** Stripe Dashboard, Linear, Vercel observability.

## 4. Scope

- **Fidelity:** production-ready.
- **Breadth:** ~9 archivos en `/tag-quality` (1 nuevo test guard incluido).
- **Interactivity:** solo strings + 1 lookup JSX en `/contract` page.
- **Time intent:** branch separada `feat/tag-quality-sprint-4` + validate-before-commit + merge directo cuando usuario confirma visual.

## 5. Layout Strategy

**Unchanged.** Sin nuevos layouts ni componentes. El contrato visual de Wave 2 + Sprint 2/3.1/3.4 se preserva intacto.

## 6. Key States

**Unchanged.** Mismo set de estados (default, sin contrato, contrato con warning, loading, sub filtrada, día 1-3, key sin values).

## 7. Interaction Model

**Unchanged.** Mismas navegaciones, mismos handlers, mismos endpoints.

## 8. Content Requirements — el core de Sprint 4

### 8.1 Glosario unificado

Aplicar consistentemente en `/tag-quality` y sus componentes:

| Antes (mezcla EN/ES)                                                              | Después (ES neutro)                                                     | Razón                                                          |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| "key" / "keys" (genérico, como sustantivo)                                        | "etiqueta" / "etiquetas"                                                | M41 — audiencia no es FOCUS-developer; necesita Spanish-neutro |
| "Tag clave" (label dropdown)                                                      | "Etiqueta"                                                              | M41 — half-translation eliminada                               |
| "Cobertura-key" (label cards drill-down)                                          | "Cobertura por etiqueta"                                                | M46 — Frankenstein eliminado                                   |
| "Promedio simple sobre las keys requeridas con values declarados" (helpText pill) | "Porcentaje del gasto que cumple las etiquetas requeridas del contrato" | M43 — jerga estadística → frase de negocio                     |
| "value" / "values" sueltos en copy                                                | "valor" / "valores"                                                     | M42 — Sprint 3.1 ya cerró parcial; cierre del resto            |
| "drill-down" residuales                                                           | "detalle"                                                               | M45 — Sprint 3.1 ya cerró by-tag-view                          |
| "tag" canonical (concepto-brand, "Analítica de Tags", "tag canónico")             | **KEEP**                                                                | Brand term, feature name                                       |
| "tag_key" / "tag_value" / "Tags_json" (columnas FOCUS)                            | **KEEP**                                                                | Whitelist Azure/FOCUS DESIGN.md                                |
| "tenant" / "workspace de Fabric"                                                  | **KEEP**                                                                | Decisión usuario en discovery Q2 — audiencia los conoce        |

### 8.2 Cambios por archivo

| Archivo                                                                            | Cambios concretos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx`                    | `<label>Tag clave</label>` → `<label>Etiqueta</label>`. Optgroup labels "Canónicas del contrato" y "Otras detectadas" mantienen redacción (no mezclan EN/ES). Sufijo "· CANÓNICA" mantiene (es badge upper).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`    | Pill labels: `Cobertura de ${selectedKey}` → `Cobertura de la etiqueta ${selectedKey}`. HelpText pill (`pillHelp`): `'Cifras del mes vigente bajo gobierno del contrato firmado.'` mantiene; `'Si se ancla ${selectedKey}...'` → `'Si se ancla la etiqueta ${selectedKey}...'`; `'Seleccione una key para ver su cobertura.'` → `'Seleccione una etiqueta para ver su cobertura.'`. Cards drill-down ContractCard helpText: `'Cobertura-key: $ del mes con tag presente vs $ sin tag presente.'` → `'Cobertura por etiqueta: $ del mes con la etiqueta presente vs $ sin la etiqueta presente.'`. NonContractCard helpText: `'Cobertura-key: $ con tag ${m.key} presente vs $ sin esa tag.'` → `'Cobertura por etiqueta: $ con ${m.key} presente vs $ sin ${m.key}.'`. Subtitle Card: `'Requerida en contrato' / 'Opcional en contrato'` mantiene. Mensaje "Seleccione una key del dropdown para ver detalle." → "Seleccione una etiqueta del dropdown para ver detalle."                                                                                                                         |
| `apps/web/src/components/tag-quality/quick-wins-table.tsx`                         | Title `'Categorías para mejorar — top 5 sin las keys requeridas'` → `'...sin las etiquetas requeridas'`. Subtitle `'Top 5 categorías Azure con más costo sin las keys requeridas del contrato.'` → `'...sin las etiquetas requeridas del contrato.'`. Empty state copy `'Sin categorías por debajo del estándar. Cobertura completa este mes.'` mantiene.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx`                       | Table header `<th>Key</th>` → `<th>Etiqueta</th>`. `<th>Values aceptados</th>` → `<th>Valores aceptados</th>`. `<th>$ del mes con tag presente</th>` → `<th>$ del mes con esa etiqueta presente</th>`. Cell `'(sin values — reabrir contrato)'` → `'(sin valores — reabrir contrato)'`. **M48 FIX:** `<strong>{o.subAccountId}</strong>` (linea ~88) → `<strong title={o.subAccountId}>{subName(o.subAccountId)}</strong>` con `subName` = lookup en `rawSubs` (ya cargado en page desde Wave 2). GUID queda accesible via `title` para inspección técnica si hace falta. Subtítulo empty state "El tenant aún no tiene un contrato..." → **mantiene** (decisión Q2).                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/src/components/tag-quality/contract-wizard.tsx`                          | Validation messages: `'Cada key necesita un nombre (no puede quedar vacío).'` → `'Cada etiqueta necesita un nombre (no puede quedar vacío).'`. `La key "${name}" aparece más de una vez en el contrato.` → `La etiqueta "${name}" aparece más de una vez en el contrato.`. `La key "${name}" no tiene valores: marque...` → `La etiqueta "${name}" no tiene valores: marque...`. Detected zone H4: `'Tags detectados en los datos del tenant'` → KEEP (usa "Tags" canonical brand-term). Subtitle: `'Estas tag keys ya aparecen en el workspace de Fabric...'` → `'Estas etiquetas ya aparecen en el workspace de Fabric (últimos 90 días).'`. Empty detected message: `'No se detectaron tag keys en los datos.'` → `'No se detectaron etiquetas en los datos.'`. Place holders Input: `Nombre de la key (ej. Application_Service)` → `Nombre de la etiqueta (ej. Application_Service)`. ARIA labels: `Nombre de la key ${idx+1}` → `Nombre de la etiqueta ${idx+1}`. `Quitar la key ${k.name}` → `Quitar la etiqueta ${k.name}`. Label "Valores libres (cualquier valor es aceptado)" mantiene. |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx`                       | Header subtitle conditional: `'Explore la cobertura del contrato y haga drill-down por key.'` → `'Explore la cobertura del contrato y vea el detalle por etiqueta.'`. `'Explore qué porcentaje del costo tiene cada key.'` → `'Explore qué porcentaje del costo tiene cada etiqueta.'`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx` | Label control: `<label>Key</label>` (línea ~159) → `<label>Etiqueta</label>`. Resto de labels OK.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/src/components/tag-quality/contract-warning-banner.tsx`                  | Bullets template: `<code>{w.key}</code> sin valores aprobados...` mantiene (interpolación del nombre real de la key).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/src/components/tag-quality/hero-strip.tsx`                               | Sin cambios (todas las strings se pasan por props desde callers).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### 8.3 Test guard nuevo

Crear `apps/web/tests/unit/copy-no-anglicismos.test.ts`:

- **Scan dirs:** `apps/web/src/app/(dashboard)/tag-quality` y `apps/web/src/components/tag-quality`
- **Blacklist regex** (en literals dentro de JSX, no en identifiers TS):
  - `\b(key|keys|value|values)\b` con boundary manual estilo `copy-no-voseo` (`\w` lookbehind/lookahead)
  - `\bdrill-down\b`
  - `\bquick wins\b`
  - `\btag policy\b`
- **Whitelist explícita** preservada en const TS del test:
  - `BilledCost`, `EffectiveCost`, `Tags_json`, `Resource Group`, `Application_Service`, `Environment`, `tag_key`, `tag_value`, `untagged`, `Subscription`, `tag canónico`, `Tags detectados`
- **Implementación:** mirror del patrón en `copy-no-voseo.test.ts` (manual `\w` boundary porque acentos rompen `\b` en JS regex).
- **Falla por archivo**, listando línea + match para que el dev sepa qué cambiar.

Verificación: el test debe pasar tras los cambios del 8.2 (todos los anglicismos blacklisted se reemplazaron en código).

## 9. Recommended References

- `ux-writing.md` (impeccable) si existe — copy-heavy task.
- Resto heredado de Wave 2 (no se vuelven a citar).

## 10. Anti-Goals

- **NO** cambiar layout, jerarquía, paleta, tamaños, componentes.
- **NO** migrar a primitives nuevos (Sprint 3.1 ya migró wizard/sub-override-form).
- **NO** tocar lógica (state, fetch, validation flow).
- **NO** cambiar APIs ni endpoints.
- **NO** traducir "tenant", "workspace de Fabric", "Tags" (canonical brand), o términos FOCUS/Azure canonical (decisión usuario).
- **NO** introducir nuevos color tokens.
- **NO** abrir scope a Sprint 5+ (jerarquía sistémica, tabs, estados loading).

## 11. Asserts decididos

- **Glosario:** "etiqueta" para "key" alone; "tag" preservado en references brand-level y FOCUS canonical (confirmado por usuario en Phase 1 Q1).
- **"tenant" + "workspace de Fabric":** NO traducir (confirmado por usuario Q2).
- **Test guard nuevo:** `copy-no-anglicismos.test.ts` con whitelist FOCUS/Azure (mi decisión silent; QA interna que no afecta UI).
- **M48 fix:** lookup `subName(o.subAccountId)` con rawSubs ya cargado desde Wave 2; GUID accesible via `title=""` para debugging técnico.

## 12. Validation gate

Pre-commit obligatorio (mismo patrón Sprint 3.1):

1. `pnpm --filter web typecheck`
2. `pnpm --filter web lint` (0 errors; warnings preexistentes ajenos OK)
3. `pnpm --filter web test` (debe incluir el nuevo `copy-no-anglicismos.test.ts` pasando)
4. `pnpm --filter web build` (Next 16 — atrapa RSC boundary errors)

---

## Verificación final (self-review)

- [x] Sin placeholders TBD / TODO
- [x] Consistencia interna: glosario en 8.1 alineado con cambios concretos en 8.2 alineado con whitelist del test guard en 8.3
- [x] Scope contenido: Sprint 4 cierra M41+M42+M43+M46+M47+M48; M44+M45 marcados como ya cerrados; resto del backlog (Sprint 2.5, 3.2, 3.3, 5, 6, 7) explícitamente NO tocado
- [x] Ambigüedad: cada string change tiene "antes → después" literal; M48 fix tiene el patrón de lookup explícito
- [x] Anti-refs heredados de Wave 2 verificados
- [x] Decisiones del usuario (Q1 glosario, Q2 tenant/Fabric) honradas; mi decisión silent del test guard documentada como Assert no-pregunta
- [x] Términos FOCUS/Azure whitelist explícita en test guard
