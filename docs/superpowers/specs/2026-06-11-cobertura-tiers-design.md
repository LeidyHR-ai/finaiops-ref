# Cobertura tiers — 5-tier chip en Resumen de Tag Quality

**Fecha:** 2026-06-11
**Scope:** UI cosmético en `/tag-quality/overview` (HeroStrip subLine).
**Tamaño:** ~40 LOC. Single file edit.

## Motivación

El chip actual (deployado 2026-06-10, commit `d586155`) usa 3 tiers con umbrales arbitrarios (`<10` / `<30` / `>=30`). Hoy TI724 tiene 58.5% de cobertura y el chip dice "Cobertura alta" — sobrestima la madurez y rompe el principio "honestidad de datos como UI feature" (`PRODUCT.md` #3).

FinOps Foundation publica anchors numéricos (Walk ≥80%, Run ≥90%) en su capability page. Pero Juan prefiere **cortes más conservadores** que reflejen mejor la realidad operativa de tenants en proceso de madurar: el primer 50% es allocation automático (account/sub/RG hierarchy), pasar de 50→85 es donde está el trabajo real de tagging, y >98 es excepcional.

## Diseño

### Umbrales (intervalos cerrados-abiertos)

| Rango           | Analogía interna | Label en UI               |
| --------------- | ---------------- | ------------------------- |
| `pct < 50`      | arrastrándose    | **Cobertura inicial**     |
| `50 ≤ pct < 65` | gateando         | **Cobertura limitada**    |
| `65 ≤ pct < 85` | caminando        | **Cobertura intermedia**  |
| `85 ≤ pct < 98` | corriendo        | **Cobertura consistente** |
| `pct ≥ 98`      | volando          | **Cobertura integral**    |

Las analogías gerundias son vocabulario interno (este spec, conversación) — **no aparecen en el UI**. El producto mantiene estilo corporativo per `PRODUCT.md` ("experto, calmo, preciso").

### Colores (dentro de paleta existente; no se agrega ningún token nuevo)

| Tier        | Light                                   | Dark                                           | Justificación                                                                                         |
| ----------- | --------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| inicial     | `bg-destructive/10 text-destructive`    | mismo (token)                                  | Rojo Universal de `DESIGN.md`                                                                         |
| limitada    | `bg-red-50 text-red-900`                | `dark:bg-red-950/30 dark:text-red-100`         | Variante más clara del mismo Hue; distingue T2 de T1 sin crear color nuevo                            |
| intermedia  | `bg-amber-50 text-amber-900`            | `dark:bg-amber-950/30 dark:text-amber-100`     | Ya en uso en `contract-warning-banner.tsx`                                                            |
| consistente | `bg-emerald-50 text-emerald-900`        | `dark:bg-emerald-950/30 dark:text-emerald-100` | Verde Universal de `DESIGN.md`                                                                        |
| integral    | mismo que consistente + `font-semibold` | mismo                                          | Escalación por **peso tipográfico**, no por color nuevo. Respeta "Regla del Sin-Neón" y "Acento Raro" |

### Tooltip

Al hacer hover/focus sobre el chip, mostrar la rúbrica completa:

> _"<50% inicial · 50–64% limitada · 65–84% intermedia · 85–97% consistente · ≥98% integral"_

Cumple "honestidad de datos como UI feature" — el CFO/eng-leader entiende el bar sin abrir docs. Usa el primitive Tooltip ya existente (`@/components/ui/tooltip`).

### Placement

Mismo que hoy: chip leading the subLine de `HeroStrip` en `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`, seguido de `·` y el resto del subLine.

Solo aplica a la rama "con contrato firmado y `gov.total > 0`" — la rama "sin contrato" no muestra % y por lo tanto no muestra chip (sin cambio).

## Implementación

Cambios en un solo archivo: `apps/web/src/app/(dashboard)/tag-quality/overview/page.tsx`.

1. Reescribir `getCoverageLevel(pct)` para devolver 5 niveles con `label` + `className`.
2. Envolver el `<span>` actual del chip en un `Tooltip` del primitive existente, con la rúbrica como `TooltipContent`.
3. No tocar `HeroStrip.tsx` — `subLine` ya es `ReactNode`, acepta el Tooltip sin cambios.

## Out of scope

- No se extiende el chip a `/tag-quality/coverage` Explorer (otro spec).
- No se agrega trend (delta vs mes pasado).
- No se agrega icon ni emoji.
- No se hace configurable per-tenant (los 5 cortes son globales por ahora; revisar cuando entre el segundo cliente).

## Validation gate (antes de push a main)

- `pnpm --filter web typecheck`
- `pnpm --filter web lint`
- `pnpm --filter web build` (regla Next 16 — memory `feedback_next16_build_check`)

## Rollback

`git revert <commit>` y push a main. Cambio aditivo, single-file, sin migración ni infra.
