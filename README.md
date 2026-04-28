# FinAiOps

FinOps frontend con tableros prefab, IA integrada y análisis profundo de calidad de etiquetas. Lee el data layer FOCUS sobre Microsoft Fabric y persiste estado de la app en Postgres.

## Documentación

- **Spec del producto** — [docs/superpowers/specs/2026-04-27-finaiops-fase0-design.md](docs/superpowers/specs/2026-04-27-finaiops-fase0-design.md)
- **Plan de implementación** — [docs/superpowers/plans/2026-04-27-finaiops-fase0-implementation.md](docs/superpowers/plans/2026-04-27-finaiops-fase0-implementation.md)
- **Contexto del data layer** — [data-context-for-frontend.md](data-context-for-frontend.md)

## Estado actual

- Fase 0: en construcción.
- Fase 0.5+: pendientes de spec.

## Estructura

Monorepo `pnpm workspaces`:

- `apps/web/` — frontend Next.js 15 (App Router)
- `infra/` — Bicep modules para Azure
- `scripts/` — scripts utilitarios (seeds, dev setup)
- `docs/` — specs, plans, onboarding
