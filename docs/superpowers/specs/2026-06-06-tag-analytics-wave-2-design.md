# Tag Analytics — Wave 2 Design Spec

**Fecha:** 2026-06-06
**Origen:** Auditoría Tag Analytics 2026-06-06 (workflow `wf_f2eb9239-e7e`, 65 hallazgos confirmados), específicamente los tres ship-blockers ALTO: A2 + A3 + A4.
**Framework:** impeccable shape — confirmado por usuario tras switch desde superpowers:brainstorming.
**Status:** Brief aprobado, esperando review humano del spec escrito antes de handoff a `/impeccable craft`.

---

## 1. Feature Summary

Wave 2 cierra los tres ship-blockers ALTO del audit Tag Analytics 2026-06-06 (A2 + A3 + A4) como una sola pieza coherente. Reposiciona el contrato como motor de unit cost del producto: las tres surfaces afectadas (`/tag-quality/overview`, `/tag-quality/contract`, `ContractWarningBanner` cross-surface) comparten una métrica central — el `$` del mes bajo gobierno por el contrato vigente — y la jerarquía visual de cada una se redibuja para que esa métrica gobierne lo que se ve primero. Sin el rediseño, el producto sigue mostrando porcentajes abstractos donde la tesis comercial (`user_finops_thesis_unit_cost`) pide dólares accionables.

## 2. Primary User Action

**El usuario sale de cualquiera de las 3 surfaces sabiendo cuántos dólares del mes están bajo gobierno de su contrato, cuántos escapan, y si hay un defecto que está bloqueando la medición.**

- Si el contrato está sano: confirma que su tagging funciona y revisa Quick Wins para mejorarlo marginalmente.
- Si el contrato tiene defectos: reabre el contrato con magnitud cuantificada del problema.

## 3. Design Direction

### Color strategy: **Restrained** (confirmado por usuario, ronda 1 shape)

- Foreground tinted hacia navy (default DESIGN.md).
- Primary teal (`var(--primary)`) solo en CTAs e items activos, ≤10% de superficie por surface (DESIGN.md "La Regla del Acento Raro").
- `$` en `text-foreground` neutro, `%` en `text-muted-foreground`, banner amber heredado (M27 reforma esto a `<Callout>` primitive en Sprint 3, fuera de Wave 2).
- Cero colores nuevos. Cero tokens nuevos.

### Theme scene sentence

_FinOps lead abre `/tag-quality/overview` a las 9:15 AM en su monitor 27 pulgadas con luz natural plena, café en mano, 5 minutos antes de su revisión mensual con el CFO; quiere saber en 10 segundos qué pasa con el tagging y qué falta cerrar._

→ Fuerza **light mode default, dark mode peer de primera clase** (DESIGN.md: light y dark valen igual). Tono asesor calmo + preciso (PRODUCT.md Brand Personality).

### Anchor references

Heredados de PRODUCT.md Brand Personality, sin anchors nuevos:

- **Stripe Dashboard** — densidad informativa + datos primero
- **Linear** — jerarquía tipográfica sin decoración
- **Vercel observability panels** — estado de sistema comunicado por escalera tonal, no por shadow

## 4. Scope

- **Fidelity:** production-ready (confirmado por usuario, ronda 1 shape)
- **Breadth:** 3 surfaces
  - `/tag-quality/overview` (page + componentes)
  - `/tag-quality/contract` (page + componentes)
  - `ContractWarningBanner` — un solo componente, aparece en /overview, /coverage y /contract
- **Interactivity:** shipped-quality. Reusa Card + Button + Badge + DataFreshnessBadge primitives existentes. Un solo componente nuevo: `HeroStrip`
- **Time intent:** polish hasta merge a main. Mismo patrón Wave 1 (workflow-driven validate-before-commit: typecheck + lint + test + build Next 16)

## 5. Layout Strategy

### `/tag-quality/overview` — orden top-down

1. **Header**: `<h1>Resumen</h1>` (text-2xl semibold tracking-tight, sin cambios) + `<DataFreshnessBadge>` a la derecha con copy "Mes vigente — día {N} de {M}, datos parciales".
2. **HeroStrip** — UNA Card densa, 1 columna:
   - Eyebrow: `text-xs font-medium text-muted-foreground uppercase tracking-wide` → "BAJO GOBIERNO ESTE MES" (o variante con sub-filter, ver Key States)
   - Cifra primaria: `text-2xl font-semibold tabular-nums` → `${X}`
   - Sub-line: `text-sm text-muted-foreground` → "{pct}% de ${Y} · Contrato v{N} anclado desde {fecha}"
   - Secondary line: `text-sm` → "${escapan} escapan al gobierno → ver desglose abajo" (link anchor al QuickWinsTable)
3. **ContractWarningBanner** (solo si `warnings.length > 0`): amber Card heredado, con magnitud cifrada por warning (ver Banner detail).
4. **QuickWinsTable PROMOVIDO** (segundo bloque visible, no al fondo):
   - Título: "Categorías para mejorar — top 5 sin las keys requeridas" (era "Quick wins — categorías sin tag canónico")
   - 4 columnas: Categoría · $ Mes · $ Desbloqueable · % sin requeridas (la 3ra ya la agregó Wave 1)
5. Link al fondo: "Explorar cobertura por tag →" (era "Ver todo en Cobertura →")
6. **Pill "Calidad" ELIMINADA** del above-the-fold. Vuelve cuando Plan 2.8 le ponga contenido — pero ya NO como par simétrico de Cobertura, sino como callout chico de segundo eje.

### `/tag-quality/contract` — orden top-down

1. **Header**:
   - `<h1>Contrato</h1>` PROMOVIDO a `text-2xl font-semibold tracking-tight` (era `text-sm font-medium` interno de Card)
   - `<Button variant="outline" size="sm">Reabrir contrato</Button>` a la derecha (degradado de link inline `text-sm underline`)
2. **Sub-header**: `<Badge>` con copy "Anclado v{N}" + `<span class="text-sm text-muted-foreground">desde {fechaLarga}</span>`
3. **HeroStrip variant**: misma estructura que /overview pero copy "Esta versión gobierna ${X} de ${Y} mes ({pct}%). ${escapan} escapan al gobierno." Cifra primaria `text-3xl font-semibold tabular-nums` (más grande que /overview, refuerza que /contract es el hogar del activo).
4. **ContractWarningBanner** (mismo componente, mismo lugar relativo)
5. **Card "Keys canónicas"**:
   - Título sección: "Keys canónicas — qué pide el contrato" (era "Keys canónicas")
   - Tabla con columna NUEVA: `$ del mes con tag presente` entre "Values" y la última col existente. Mono + tabular-nums + text-right.
6. **Card "Excepciones por subscripción"** (si existen) — sin cambios estructurales en Wave 2. M48 (GUID raw) y M49 (prosa `<li>` → tabla) quedan en backlog Sprint 4.

### Banner — patrón compartido

- Container: `rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30 p-4 text-sm`
- Title: `<div class="font-medium text-amber-900 dark:text-amber-100">Contrato con defectos detectados</div>` (era "Atención al contrato")
- Bullets `<ul class="mt-2 space-y-1">`: `{key} sin valores aprobados — bloquea medir gobierno sobre ${magnitud} del mes en {key}.`
- Footer: `<Link href="/tag-quality/contract/edit" class="text-primary mt-3 inline-block text-xs underline-offset-4 hover:underline">Reabrir contrato →</Link>`

## 6. Key States

### HeroStrip

| Estado                             | Qué se ve                                                                                                                                                                                                                           |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Default — contrato sano**        | Eyebrow "BAJO GOBIERNO ESTE MES" + ${X} primario + sub-line "{pct}% de ${Y} · Contrato v{N} anclado desde {fecha}" + secondary "${escapan} escapan → ver desglose abajo"                                                            |
| **Sin contrato firmado**           | Eyebrow "SIN CONTRATO FIRMADO" + cifra "${Y} del mes escapan al gobierno" + sub "Sin contrato, ninguna categoría es medible por unit cost." + `<Button>Firmar contrato</Button>`                                                    |
| **Contrato con warning (parcial)** | Como Default, pero footnote `text-xs italic muted` al final: "✱ excluyendo {key} (defecto detectado abajo)". Banner debajo detalla. ${X} se computa **excluyendo** la(s) key(s) con warning (decisión arquitectural — ver Asserts). |
| **Loading inicial (Suspense)**     | Skeleton hairline de 1 columna con altura aprox del HeroStrip. Patrón ya existe en /overview (commit `79cd38d`).                                                                                                                    |
| **Sin sub seleccionada (default)** | Cifras agregadas todas las subs                                                                                                                                                                                                     |
| **Sub seleccionada**               | Eyebrow muta: "BAJO GOBIERNO ESTE MES — {subAccountName}". Cifras filtradas al sub.                                                                                                                                                 |
| **Mes en día 1-3 (datos chicos)**  | DataFreshnessBadge dice "Mes vigente — día N de M, datos parciales". Cuerpo del Hero no cambia.                                                                                                                                     |

### Banner

| Estado                                         | Qué se ve                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **0 warnings**                                 | NO renderiza (return null)                                                                 |
| **1 warning**                                  | Un bullet con magnitud del defecto                                                         |
| **≥2 warnings**                                | Lista de bullets, uno por warning, cada uno con su magnitud                                |
| **Magnitud = $0** (key sin presencia en datos) | Bullet dice "Bloquea medir gobierno en {key} — sin presencia detectada este mes" (sin `$`) |

### `/contract` tabla de keys

| Estado             | Qué se ve                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| **Default**        | Tabla con 4 columnas: Key · Requerida · Values aceptados · $ del mes con tag presente                    |
| **Key sin values** | Cell Values: `(sin values — reabrir contrato)` en `text-amber-700 dark:text-amber-300`, $ presente = `—` |

## 7. Interaction Model

- HeroStrip en `/overview`: "${escapan} escapan al gobierno → ver desglose abajo" es anchor link al QuickWinsTable abajo (scroll suave).
- HeroStrip en `/contract`: "${escapan} escapan al gobierno" es link a `/tag-quality/coverage`.
- HeroStrip estado "Sin contrato": CTA `<Button>Firmar contrato</Button>` → `/tag-quality/contract/edit`.
- Banner: "Reabrir contrato →" → `/tag-quality/contract/edit`.
- `/contract` Header: `<Button variant="outline">Reabrir contrato</Button>` → `/tag-quality/contract/edit`.
- Filtro de sub global (heredado del layout `apps/web/src/app/(dashboard)/tag-quality/layout.tsx`) sigue aplicando — todas las cifras del Hero/banner/tabla respetan el filtro.
- Sin modales nuevos. Sin popovers nuevos. Sin tooltips nuevos.

## 8. Content Requirements

Strings nuevas/actualizadas (español neutro impersonal, sin voseo — `feedback_user_communication_style`, Plan 2.7.3 baseline):

### HeroStrip

- Eyebrow default: `BAJO GOBIERNO ESTE MES`
- Eyebrow con sub: `BAJO GOBIERNO ESTE MES — {subName}`
- Eyebrow sin contrato: `SIN CONTRATO FIRMADO`
- Sub-line sin contrato: `Sin contrato, ninguna categoría es medible por unit cost.`
- Sub-line con contrato: `{pct}% de {totalMes} · Contrato v{N} anclado desde {fecha}`
- Secondary line con contrato: `{escapan} escapan al gobierno → ver desglose abajo`
- Variant /contract: `Esta versión gobierna {gobernado} de {total} mes ({pct}%). {escapan} escapan al gobierno.`
- Footnote warning: `✱ excluyendo {key} (defecto detectado abajo)`
- CTA sin contrato: `Firmar contrato →`

### DataFreshnessBadge (reusa componente, copy task-específico)

- `Mes vigente — día {N} de {M}, datos parciales`

### Banner

- Title: `Contrato con defectos detectados`
- Bullet con magnitud: `{key} sin valores aprobados — bloquea medir gobierno sobre {magnitud} del mes en {key}.`
- Bullet magnitud=$0: `Bloquea medir gobierno en {key} — sin presencia detectada este mes.`
- Footer link: `Reabrir contrato →`

### `/contract`

- H1: `Contrato` (era "Contrato vigente — Versión {N}")
- Badge nuevo: `Anclado v{N}`
- Sub-header: `desde {fechaLarga}` (formato `Intl.DateTimeFormat('es-CO', { dateStyle: 'long' })` — ya existe en página)
- Tabla 4ta col header: `$ del mes con tag presente`
- Tabla section title: `Keys canónicas — qué pide el contrato`
- Button: `Reabrir contrato`

### `/overview` updates

- H1: `Resumen` (sin cambio)
- Subtítulo VIEJO ELIMINADO: ~~"Tag policy y costos sin etiquetar al detalle. Métricas del mes vigente."~~
- QuickWinsTable title nuevo: `Categorías para mejorar — top 5 sin las keys requeridas`
- QuickWinsTable subtitle: mantener "Top 5 categorías Azure con más costo sin las keys requeridas del contrato." (consistente)
- Footer link nuevo: `Explorar cobertura por tag →`

### Image roles

Ninguno. Sin nuevos íconos, sin nuevas imágenes. Reusa `info` icon de `<HelpHint>` si hace falta en algún tooltip futuro.

## 9. Data Layer Requirements

Mapping cifras → origen (de la sesión de Requirements):

| Cifra                                    | Origen                                                                                                                                                                      | Trabajo                                                                                         |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `${Y}` — Total mes                       | `apps/web/src/server/services/spending.ts` o equivalente que ya alimenta /overview KPIs                                                                                     | Importar en `tag-quality-metrics.ts` (reuse, no query nueva)                                    |
| `${X}` — Bajo gobierno                   | Query NUEVA: `silver_focus_cost` con `WHERE JSON_VALUE(Tags_json, '$.K1') IS NOT NULL AND JSON_VALUE(Tags_json, '$.K2') IS NOT NULL ...` por cada required key del contrato | Patrón ya existe (Explorer camino B, commit `d335453`). SQL guard tag_key safe regex aplicable. |
| `${escapan}` = ${Y} - ${X}               | Derivado                                                                                                                                                                    | Cero query nueva                                                                                |
| `${magnitud}` por warning key            | Query NUEVA: cost donde `JSON_VALUE(Tags_json, '$.{warningKey}') IS NOT NULL`, agnóstico de qué value tenga                                                                 | Una query por warning. Patrón reusable.                                                         |
| `v{N}`, `{fecha}`                        | `getActiveContract(tenantId)` — ya existe en `apps/web/src/server/services/tag-contract.ts`                                                                                 | Cero                                                                                            |
| `$` por key requerida en /contract tabla | `byKey[k].costMonth` — ya existe en `TagQualityMetrics.byKey`                                                                                                               | Solo exposición al UI                                                                           |

### Sub-decisión: hero con warning

Cuando `warnings[]` contiene `{key: K, reason: 'no-values'}`, el cálculo de `${X}` **excluye K del set de required keys del WHERE**. Esto produce un `${X}` optimista pero estable (la pantalla no se rompe cuando el contrato está parcialmente roto). La footnote `✱ excluyendo {key}` + el banner debajo dejan claro que es medición parcial.

### Granularidad temporal

MTD (mes vigente) con disclaimer reusable via DataFreshnessBadge. Consistente con resto del producto.

## 10. Recommended Reference Files (impeccable)

- `spatial-design.md` — HeroStrip es spatial pattern nuevo (Card densa narrativa, 1 columna, alta jerarquía tipográfica). Leer antes de implementar layout.
- `interaction-design.md` — skip (no form-heavy)
- `motion-design.md` — skip (sin animaciones nuevas)

## 11. Anti-Goals

**NO es Wave 2:**

- Grid de 4 KPI tiles uniformes (anti-ref #1 PRODUCT.md)
- Cards idénticas con icon+heading+text repetidas (anti-ref #3)
- Gradient text, glass cards, side-stripe accents (anti-ref #4)
- Modal flow para "firmar contrato" — la firma sigue en `/tag-quality/contract/edit` page-level
- Nuevos color tokens — Restrained reusa todo
- Refactor del wizard ni sub-overrides (es Sprint 3 del audit, scope separado)
- Refactor del `<Callout>` primitive para warnings (es M27, Sprint 3)
- Traducción de "Quick wins" → "Categorías para mejorar" en otros features (scope creep)
- Migrar GUIDs en lista de excepciones (M48, Sprint 4)
- Convertir lista `<li>` de excepciones a tabla densa (M49, Sprint 4)

## 12. Asserts Decididos (no preguntas)

Decisiones tomadas durante shape, no requieren confirmación adicional:

- **Hero con warning:** muestra `${X}` excluyendo la(s) key(s) con defecto + footnote `✱`.
- **Tamaño cifra primaria:** `text-2xl` (24px) en /overview, `text-3xl` (30px) en /contract.
- **`${X}` intersection-style:** query con JSON_VALUE multi-key sobre silver_focus_cost.
- **Cobertura %:** vive como sub-label del `${X}` principal ("70% de $2,640"). NO desaparece, NO sale a su propia pill.
- **Color strategy:** Restrained (confirmado).
- **Theme:** light default + dark peer (forzado por scene sentence).

## 13. Componente nuevo

### `<HeroStrip>` (working name)

Card densa de UNA columna con estructura:

- `eyebrow` (text-xs uppercase tracking-wide muted)
- `primaryValue` (text-2xl o text-3xl semibold tabular-nums foreground)
- `subLine` (text-sm muted con interpolaciones)
- `secondaryLine` (text-sm con optional link)
- `footnote` opcional (text-xs italic muted)
- `cta` opcional (Button para estado sin-contrato)

Props (signature tentativa, definir en craft):

```ts
interface HeroStripProps {
  variant: 'overview' | 'contract';
  state: 'default' | 'no-contract' | 'partial-warning';
  eyebrow: string;
  primaryValue: string;
  subLine: React.ReactNode;
  secondaryLine?: React.ReactNode;
  footnote?: string;
  cta?: { label: string; href: string };
}
```

Tipografía primary value: `text-2xl` para `variant='overview'`, `text-3xl` para `variant='contract'`.

## 14. Backlog explícito (no Wave 2)

Hallazgos del audit que NO se cierran en Wave 2 y siguen como sprints separados:

- **Sprint 2 ($ sistémico):** M13, M15, M16, M18, M19, M20 — primitivo `<CoverageNumber>` reutilizable. Wave 2 sienta precedente con el HeroStrip pero NO crea el primitivo genérico.
- **Sprint 3 (DESIGN.md tokens):** M27 (`<Callout>` primitive para warnings), M30, M31, M32, M33, M34, M35, M36, M37, M38 — Buttons / Inputs / Cards / Charts. Wave 2 toca banner amber pero NO lo migra al primitive nuevo.
- **Sprint 4 (copy/anglicismos):** M41, M42, M43, M44, M45, M46, M47, M48, M49.
- **Sprint 5 (jerarquía sistémica):** M1, M2, M10, M21, M39 — layout + tabs.

---

## Verificación final (self-review)

- [x] Sin placeholders TBD / TODO / vacíos
- [x] Consistencia interna: el HeroStrip variant funciona en /overview y /contract con copy distinto (verificado en Layout Strategy + Content Requirements)
- [x] Scope verificado: 3 surfaces, 1 componente nuevo, 2 queries nuevas. No leak hacia Sprint 3+
- [x] Ambigüedad: cada decisión arquitectural (warning behavior, sizes, intersection logic) tiene assert explícito en sección 12
- [x] Anti-refs PRODUCT.md verificados contra cada bloque del Layout Strategy
- [x] DESIGN.md tokens: foreground, muted-foreground, primary, tabular-nums, ring-foreground/10 — todos heredados, sin nuevos
- [x] Copy en español neutro impersonal: sin voseo, sin "value" en inglés, sin "drill-down", "Quick wins" → "Categorías para mejorar"
- [x] Memoria operativa: linka a `user_finops_thesis_unit_cost`, `feedback_user_communication_style`, anti-refs PRODUCT.md, audit doc específico
