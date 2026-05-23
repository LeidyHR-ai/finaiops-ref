---
target: /overview
total_score: 16
p0_count: 2
p1_count: 2
timestamp: 2026-05-23T14-33-48Z
slug: apps-web-src-app-dashboard-overview-page-tsx
---

# Critique: /overview

## Design Health Score

| #         | Heuristic                   | Score     | Key issue                                                                                    |
| --------- | --------------------------- | --------- | -------------------------------------------------------------------------------------------- |
| 1         | Visibility of System Status | 2/4       | Suspense fallback={null} (page.tsx:68); sin "datos al X UTC"; sin badge D-1 parcial          |
| 2         | Match System / Real World   | 3/4       | Español + términos FOCUS bien; "Cobertura tags (App)" sin explicar para CFO                  |
| 3         | User Control & Freedom      | 2/4       | Filtros vía PageControlBar; sin reset ni clear inline                                        |
| 4         | Consistency & Standards     | 1/4       | Chart palette ignora tokens (DEFAULT_COLORS neon hardcoded); KPI labels mezclan 3 gramáticas |
| 5         | Error Prevention            | 2/4       | Lógica tenant-tz cuidada; sin empty-state guard si dailySeries o topServices es []           |
| 6         | Recognition Over Recall     | 2/4       | Sin legend explicada, sin tooltip en Cobertura, sin indicador de período activo en cada tile |
| 7         | Flexibility & Efficiency    | 1/4       | Cero shortcuts, sin export, sin save view, sin drill desde chart, sin compare-mode           |
| 8         | Aesthetic & Minimalist      | 2/4       | Layout limpio pero genérico; el stack neón del chart aplasta a los KPIs (viola Acento Raro)  |
| 9         | Error Recovery              | 1/4       | Si getOverviewData lanza, "Algo salió mal" sin guidance ni retry visible                     |
| 10        | Help & Documentation        | 0/4       | Cero ayuda contextual: sin tooltip, sin glossary link                                        |
| **Total** |                             | **16/40** | Pobre — overhaul significativo necesario                                                     |

## Anti-Patterns Verdict

LLM: Anti-ref #1 (hero-metric bento) confirmado. Plantilla genérica de FinOps tool. Smoking gun: DEFAULT_COLORS hex neón hardcoded en area-chart.tsx:28; CartesianGrid stroke "#e5e5e5" hardcoded.

Deterministic: 0 findings en 5 archivos — pero detector regex-based no ve tokens resueltos por Tailwind ni hex arrays en JS. El "limpio" es engañoso.

Visual overlays: N/A (browser automation no disponible).

## Overall Impression

La pantalla MÁS vista del producto es la MÁS genérica. PRODUCT.md define "El Panel del Piloto" (denso, sin decoración) y el Overview es lo opuesto: densidad baja (4 cifras above the fold) Y ruido alto (stack neón de 6 colores). La oportunidad #1 no es polish, es redefinir qué va en esta ruta.

## What's Working

1. Lógica tenant-tz cuidada (page.tsx:22-43): isCurrentMonth cruzando 3 valores to. Comentarios explican el porqué.
2. Delta tone correcto en KPI: verde cost-decrease, rojo cost-increase, flecha + magnitud (kpi-tile.tsx:26-32). Doble canal WCAG AA.
3. KPI tiles linkean a drill-down con filtros preservados (appendGlobalFilters): scent de información sólido.

## Priority Issues

P0 - Chart palette ignora el design system entero. area-chart.tsx:28 DEFAULT_COLORS = 6 hex Tailwind neón. Stroke del grid "#e5e5e5" hardcoded. Viola 3 reglas DESIGN.md (Sin-Neón, Semántica vs Brand, Multi-tenant ready). Fix: var(--chart-1..5) + var(--border) en stroke. Comando: /impeccable colorize.

P0 - Ausencia total de surface de honestidad de datos. Sin "datos al D-1 (parcial)", sin freshness, sin badge de partial-day en último punto del area chart. Viola Principle 3. Fix: badge inline + tooltip en partial-day. Comando: /impeccable harden.

P1 - Hero-metric bento confirmado. 4 KPI tiles uniformes (page.tsx:72-98). Fix: reemplazar 1 KPI por narrativa con unit-cost inline, o demote 2 KPIs a inline en sección de chart. Comando: /impeccable shape -> /impeccable layout.

P1 - Suspense fallback={null} deja PageControlBar invisible (page.tsx:68). Layout jump. Fix: skeleton h-9 hairline. Comando: /impeccable harden.

P2 - BarList: 10 barras teal idénticas, cero anomaly highlight (bar-list.tsx:33). Fix: top 3 en chart-1, resto en muted-foreground. Comando: /impeccable colorize.

P2 - Cero ayuda contextual en "Cobertura tags (App)" (page.tsx:94). Fix: tooltip explicativo. Comando: /impeccable clarify.

## Persona Red Flags

María (FinOps lead): sin anomaly preview, sin freshness, sin unit-cost, sin top-mover. Bookmark a /anomalies y skip Overview.

Carlos (eng leader): 6 categorías neón sin foco. Sale con "gasto subió" sin nada accionable.

Lucía (CFO): no sabe qué es Cobertura tags. "Total mes" sin "al cierre de D-1 (parcial)". Emaila "¿esto es definitivo?".

## Minor Observations

- H1 "Overview" en inglés (UI es español-primario).
- maximumFractionDigits 0 pierde precisión sub-$1.
- stackKeys.slice(0, 6) trunca silenciosamente.
- KpiTile label sin font-medium ni tracking — diverge DESIGN.md.
- Recharts legend default sin estilar.
- KPI tiles wrapped en Link sin aria-label compuesto.

## Questions to Consider

1. ¿Por qué la ruta más vista es la menos product-specific?
2. ¿Dónde vive "unit cost primero" en serio? ¿El 2º KPI debería ser USD por App tagueada?
3. ¿Si el chart grisara todo excepto lo que más crece, no sería esa la feature entera?
