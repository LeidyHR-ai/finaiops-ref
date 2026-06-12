> [!IMPORTANT]
> ## 📚 Copia de referencia — NO deployable
>
> Este repositorio es una **copia de referencia** del proyecto FinAiOps,
> alojada en la organización **TI724** para consulta y uso interno.
>
> **No puede deployar a producción**, por diseño:
> - **GitHub Actions está desactivado** a nivel de repositorio.
> - Los workflows de CI/CD (`deploy.yml`, `pr.yml`) **fueron eliminados**.
>
> El repositorio vivo que sí deploya a Azure es `juanpper1984/finaiops`.
> Cualquier cambio destinado a producción debe hacerse allí, no aquí.

---

# FinAiOps

FinOps frontend con tableros prefab, IA integrada y análisis profundo de calidad de etiquetas. Lee el data layer FOCUS sobre Microsoft Fabric y persiste estado de la app en Postgres.

## Estado actual

- **Fase 0** (single-tenant MVP) — completa, pendiente de probar end-to-end con Fabric real y Azure deploy.
- **Fase 0.5** (etiquetas propias sticky) — diferida a brainstorming separado.
- **Fase 1+** — multi-tenant, chat IA agentico, SaaS público — pendientes de spec.

## Documentación

- **Spec del producto** — [docs/superpowers/specs/2026-04-27-finaiops-fase0-design.md](docs/superpowers/specs/2026-04-27-finaiops-fase0-design.md)
- **Plan de implementación** — [docs/superpowers/plans/2026-04-27-finaiops-fase0-implementation.md](docs/superpowers/plans/2026-04-27-finaiops-fase0-implementation.md)
- **Contexto del data layer** — [data-context-for-frontend.md](data-context-for-frontend.md)

## Estructura

Monorepo `pnpm workspaces`:

- `apps/web/` — frontend Next.js 16 (App Router)
- `infra/` — Bicep modules para Azure
- `scripts/` — scripts utilitarios (seed, etc.)
- `docs/` — specs, plans, onboarding

## Quickstart local (modo `USE_FAKE_DATA`)

Sin Azure ni Fabric, podés correr la app contra fixtures:

```bash
# 1. Instalar deps
pnpm install

# 2. Levantar Postgres local
docker run -d --name finaiops-pg \
  -e POSTGRES_PASSWORD=devpassword \
  -e POSTGRES_DB=finaiops_dev \
  -p 5432:5432 postgres:16

# 3. Aplicar el schema
DATABASE_URL='postgres://postgres:devpassword@localhost:5432/finaiops_dev' \
  pnpm --filter web db:push

# 4. (Opcional) Seedar tableros prefab
DATABASE_URL='postgres://postgres:devpassword@localhost:5432/finaiops_dev' \
  pnpm exec tsx scripts/seed-dashboards.ts

# 5. Crear apps/web/.env.local
cat > apps/web/.env.local <<EOF
USE_FAKE_DATA=true
DATABASE_URL=postgres://postgres:devpassword@localhost:5432/finaiops_dev
AUTH_ALLOWED_EMAILS=juan.perez@ti724.com
NEXTAUTH_URL=http://localhost:3000
EOF

# 6. Run
pnpm dev
```

Visitá http://localhost:3000. **Nota:** sin un Azure AD configurado, el login se va a quedar en la página de sign-in. Para evitar el redirect en dev, podés exportar `AUTH_ALLOWED_EMAILS=` (vacío) y comentar el middleware o configurar un Azure AD app registration de prueba.

## Quickstart con Fabric real (sin deploy)

```bash
# Bajá las credenciales reales del Key Vault.
# Nota: kv-kpi-platform es un nombre legacy de un producto sibling
# discontinuado; sigue siendo el KV físico que guarda los Fabric creds.
az keyvault secret show --vault-name kv-kpi-platform \
  --name fabric-creds-test --query value -o tsv > /tmp/fabric.json

# .env.local
cat > apps/web/.env.local <<EOF
USE_FAKE_DATA=false
KV_FABRIC_URI=https://kv-kpi-platform.vault.azure.net
KV_FINAIOPS_URI=https://<tu-kv-finaiops>.vault.azure.net
DATABASE_URL=postgres://postgres:devpassword@localhost:5432/finaiops_dev
AUTH_ALLOWED_EMAILS=juan.perez@ti724.com
EOF

az login    # para que DefaultAzureCredential pueda leer Key Vault
pnpm dev
```

## Producción (Azure Container Apps)

1. Provisionar la infraestructura:

   ```bash
   az deployment sub create \
     --location eastus2 \
     --template-file infra/main.bicep \
     --parameters infra/parameters/prod.bicepparam
   ```

   Revisá [infra/README.md](infra/README.md) — incluye un paso post-deploy para tighten el role assignment al secret específico del Fabric.

2. Cargar secretos a `kv-finaiops`:
   - `postgres-connection-string`
   - `anthropic-api-key`
   - `nextauth-secret` (32 bytes random)
   - `azure-ad-client-secret` (de la app registration de NextAuth)

3. CI/CD:
   - PRs a main → `.github/workflows/pr.yml` corre lint + typecheck + tests + build
   - Push a main → `.github/workflows/deploy.yml` builda + pushea imagen + actualiza Container App. Configurá los secretos `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` en GitHub Actions.

## Scripts

- `pnpm dev` — Next.js dev server en :3000
- `pnpm build` — production build
- `pnpm test` — unit + integration tests (Vitest)
- `pnpm lint` — ESLint
- `pnpm typecheck` — TypeScript check
- `pnpm format` — Prettier
- `pnpm --filter web db:generate` — regenerar migración desde el schema
- `pnpm --filter web db:push` — sincronizar schema con la DB (dev)
- `pnpm --filter web db:migrate` — aplicar migraciones (prod)

## Tests

- Unit: 25 tests pasando — secrets loader, fabric pool mock, fabric query helpers, sql guard, tag-quality calculators, consistency algorithm.
- Integration & E2E: arquitectura preparada (testcontainers + Playwright instalados), tests específicos pendientes de Phase 10 cuando esté el deploy.

## Decisiones técnicas notables

- **Next.js 16** — incluye breaking changes vs Next 15: `middleware.ts → proxy.ts`, async `searchParams`/`params`, `next lint` removido. Aplicados desde el inicio.
- **Recharts (no Tremor)** — descartamos Tremor por peer warnings con React 19. Recharts es más maduro y tiene compatibilidad asegurada.
- **Drizzle ORM + UUID v7** — schema usa `pg_uuidv7`. Si Azure Postgres Flex no tiene la extension, swap a `uuid-ossp` + `uuid_generate_v4` (documentado en [drizzle/README.md](apps/web/drizzle/README.md)).
- **Fake data layer** — `USE_FAKE_DATA=true` activa fixtures realistas (3 subs × 90 días × 10 servicios) para dev local sin Fabric.

## Roadmap

| Fase | Estado          | Scope                                                                                                                      |
| ---- | --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 0    | ✅ Implementada | 5 tableros prefab + Tag Quality 6 dimensiones + chat IA streaming + auth Azure AD + infra Bicep                            |
| 0.5  | Pendiente       | Tag overlays, reglas auto-asignación, taxonomías, business mappings                                                        |
| 1    | Pendiente       | Multi-tenant asistido (selector de cliente, RLS, roles) + tableros 6-9 (Commitments, Unit Economics, Marketplace, Invoice) |
| 2    | Pendiente       | Chat IA agentico, Forecast, Recommendations                                                                                |
| 3    | Pendiente       | SaaS público, multicloud                                                                                                   |
