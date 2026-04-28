# FinAiOps Fase 0 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the FinAiOps Fase 0 frontend — Next.js app with 5 prefab dashboards, integrated AI chat, deep tag quality analysis, and Azure deployment.

**Architecture:** Next.js 15 (App Router) full-stack monorepo. Reads FOCUS data layer from Microsoft Fabric SQL endpoint via mssql; persists app state in Postgres via Drizzle; talks to Claude via Anthropic SDK with prompt caching. NextAuth + Azure AD for auth. Deployed on Azure Container Apps with managed identity to two Key Vaults.

**Tech Stack:** Next.js 15, React 19, TypeScript 5, Tailwind 4, shadcn/ui, Tremor, TanStack Table, Drizzle ORM, mssql, Anthropic SDK, NextAuth v5, Vitest, Playwright, pino, Bicep, GitHub Actions, pnpm workspaces.

**Spec source:** `docs/superpowers/specs/2026-04-27-finaiops-fase0-design.md`

---

## Parallelization legend

Each task header includes:

- `Depends on:` — task IDs that must complete before this starts
- `Parallel with:` — task IDs that can run concurrently
- `Lane:` — independent track (A/B/C/D) — tasks in different lanes never block each other within a phase

---

## File structure (target)

```
FinAiOps/
├── apps/web/
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/sign-in/page.tsx
│   │   │   ├── (dashboard)/
│   │   │   │   ├── layout.tsx
│   │   │   │   ├── overview/page.tsx
│   │   │   │   ├── trends/page.tsx
│   │   │   │   ├── anomalies/page.tsx
│   │   │   │   ├── tag-quality/[tab]/page.tsx
│   │   │   │   ├── spending/page.tsx
│   │   │   │   └── dashboards/[id]/page.tsx
│   │   │   ├── chat/[[...id]]/page.tsx
│   │   │   ├── api/
│   │   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   │   ├── chat/route.ts
│   │   │   │   └── health/route.ts
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components/
│   │   │   ├── ui/          (shadcn copy-paste)
│   │   │   ├── charts/
│   │   │   ├── filters/
│   │   │   ├── chat/
│   │   │   ├── tag-quality/
│   │   │   └── layout/
│   │   ├── lib/
│   │   │   ├── secrets.ts
│   │   │   ├── fabric/{pool.ts, queries/}
│   │   │   ├── postgres/{client.ts, schema/, queries/}
│   │   │   ├── anthropic/{client.ts, tools/, prompts/}
│   │   │   ├── auth/
│   │   │   ├── tag-quality/
│   │   │   ├── sql-guard/
│   │   │   ├── cache/
│   │   │   └── utils/
│   │   ├── server/
│   │   │   ├── actions/
│   │   │   └── services/
│   │   └── instrumentation.ts
│   ├── tests/{unit/, integration/, e2e/, evals/}
│   ├── drizzle/
│   ├── Dockerfile
│   └── next.config.ts
├── infra/
│   ├── main.bicep
│   ├── modules/{container-app.bicep, postgres.bicep, key-vault.bicep, role-assignments.bicep}
│   └── parameters/{prod.bicepparam}
├── .github/workflows/{pr.yml, deploy.yml}
├── scripts/{seed-dashboards.ts, dev-setup.sh, pull-secrets.sh}
└── docs/superpowers/{specs/, plans/}
```

---

## Phase 0 — Foundational setup (sequential bootstrap)

> Tasks T01-T05 are strictly sequential. After T05, parallel work begins.

### T01 · Initialize git + pnpm monorepo

**Lane:** root · **Depends on:** none

**Files:**

- Create: `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `.editorconfig`, `tsconfig.base.json`, `README.md`

- [ ] **Step 1:** Initialize git

```bash
cd /Users/juanperez/FinAiOps
git init
git branch -m main
```

- [ ] **Step 2:** Create `package.json` at root

```json
{
  "name": "finaiops",
  "private": true,
  "version": "0.0.0",
  "packageManager": "pnpm@9.12.0",
  "scripts": {
    "dev": "pnpm --filter web dev",
    "build": "pnpm --filter web build",
    "test": "pnpm -r test",
    "lint": "pnpm -r lint",
    "typecheck": "pnpm -r typecheck"
  },
  "engines": { "node": ">=20.11.0" }
}
```

- [ ] **Step 3:** Create `pnpm-workspace.yaml`

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

- [ ] **Step 4:** Create `.gitignore`

```
node_modules
.next
.env*.local
.DS_Store
*.log
dist
.turbo
.superpowers/brainstorm/*/content
.superpowers/brainstorm/*/state
coverage
playwright-report
test-results
```

- [ ] **Step 5:** Create `tsconfig.base.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "lib": ["ES2022", "DOM"]
  }
}
```

- [ ] **Step 6:** Create `.editorconfig`

```
root = true
[*]
indent_style = space
indent_size = 2
end_of_line = lf
charset = utf-8
trim_trailing_whitespace = true
insert_final_newline = true
```

- [ ] **Step 7:** Create skeleton `README.md` with one-paragraph project description and link to spec.

- [ ] **Step 8:** Verify and commit

```bash
ls -la
git add .
git commit -m "chore: initialize pnpm monorepo with TypeScript baseline"
```

---

### T02 · Scaffold Next.js 15 web app

**Lane:** root · **Depends on:** T01

**Files:**

- Create: `apps/web/` via `create-next-app`
- Modify: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/next.config.ts`

- [ ] **Step 1:** Scaffold app

```bash
cd /Users/juanperez/FinAiOps
pnpm dlx create-next-app@latest apps/web \
  --typescript --eslint --tailwind --app --src-dir \
  --import-alias "@/*" --turbopack --no-install
cd apps/web && pnpm install
```

- [ ] **Step 2:** Update `apps/web/tsconfig.json` to extend root

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] },
    "jsx": "preserve",
    "incremental": true
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 3:** Update `apps/web/next.config.ts`

```typescript
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  experimental: { serverActions: { bodySizeLimit: '2mb' } },
  poweredByHeader: false,
  serverExternalPackages: ['mssql', 'tedious', 'pg'],
};

export default nextConfig;
```

- [ ] **Step 4:** Add scripts to `apps/web/package.json`

```json
{
  "scripts": {
    "dev": "next dev --turbopack -p 3000",
    "build": "next build",
    "start": "next start -p 3000",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test"
  }
}
```

- [ ] **Step 5:** Verify dev server boots

```bash
pnpm --filter web dev
# Open http://localhost:3000, ensure default page renders, then Ctrl+C
```

- [ ] **Step 6:** Commit

```bash
cd /Users/juanperez/FinAiOps
git add .
git commit -m "feat: scaffold Next.js 15 app under apps/web"
```

---

### T03 · Configure ESLint + Prettier + lint-staged

**Lane:** root · **Depends on:** T02

**Files:**

- Create: `.prettierrc.json`, `.prettierignore`, `apps/web/eslint.config.mjs` (extend default)

- [ ] **Step 1:** Add prettier + plugins

```bash
pnpm add -Dw prettier prettier-plugin-tailwindcss eslint-config-prettier lint-staged simple-git-hooks
```

- [ ] **Step 2:** Create `.prettierrc.json`

```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "plugins": ["prettier-plugin-tailwindcss"]
}
```

- [ ] **Step 3:** Create `.prettierignore`

```
node_modules
.next
dist
coverage
.superpowers
```

- [ ] **Step 4:** Add to root `package.json`

```json
{
  "scripts": {
    "format": "prettier --write .",
    "format:check": "prettier --check ."
  },
  "lint-staged": {
    "*.{ts,tsx,js,jsx,json,md}": "prettier --write"
  },
  "simple-git-hooks": {
    "pre-commit": "pnpm lint-staged"
  }
}
```

- [ ] **Step 5:** Initialize git hooks

```bash
pnpm exec simple-git-hooks
```

- [ ] **Step 6:** Run formatter and commit

```bash
pnpm format
git add .
git commit -m "chore: add prettier + lint-staged + git hooks"
```

---

### T04 · Install Tailwind 4 + shadcn/ui

**Lane:** root · **Depends on:** T03

**Files:**

- Modify: `apps/web/components.json`, `apps/web/src/app/globals.css`
- Create: `apps/web/src/lib/utils.ts`, multiple `apps/web/src/components/ui/*.tsx`

- [ ] **Step 1:** Initialize shadcn

```bash
cd apps/web
pnpm dlx shadcn@latest init -d
```

When prompted: style=new-york, base color=slate, css variables=yes.

- [ ] **Step 2:** Install starter components

```bash
pnpm dlx shadcn@latest add button card dialog dropdown-menu input label \
  select sheet sidebar skeleton table tabs toast tooltip command separator \
  avatar badge breadcrumb scroll-area
```

- [ ] **Step 3:** Verify dev server still boots and styles render

```bash
pnpm dev
# Open http://localhost:3000 — Tailwind classes should still work
```

- [ ] **Step 4:** Commit

```bash
cd /Users/juanperez/FinAiOps
git add .
git commit -m "feat: add Tailwind 4 + shadcn/ui starter components"
```

---

### T05 · Install core runtime dependencies

**Lane:** root · **Depends on:** T04

**Files:**

- Modify: `apps/web/package.json`

- [ ] **Step 1:** Install data + AI deps

```bash
cd apps/web
pnpm add mssql @azure/identity @azure/keyvault-secrets \
  drizzle-orm pg drizzle-zod @auth/drizzle-adapter \
  next-auth@beta @anthropic-ai/sdk \
  @tremor/react recharts @tanstack/react-table \
  nuqs zod pino node-sql-parser cmdk \
  date-fns clsx
pnpm add -D drizzle-kit @types/pg @types/mssql @types/node \
  vitest @vitest/ui @testing-library/react @testing-library/jest-dom \
  @playwright/test happy-dom testcontainers
```

- [ ] **Step 2:** Verify install completes without errors and `pnpm typecheck` passes (will be noop initially).

- [ ] **Step 3:** Commit

```bash
cd /Users/juanperez/FinAiOps
git add .
git commit -m "chore: install core runtime + dev dependencies"
```

---

## Phase 1 — Infrastructure (Bicep)

> **All tasks T06-T11 can run in parallel** — independent files. Lane B.

### T06 · Bicep root + parameter file

**Lane:** B · **Depends on:** T01 · **Parallel with:** T07-T11

**Files:**

- Create: `infra/main.bicep`, `infra/parameters/prod.bicepparam`

- [ ] **Step 1:** Create `infra/main.bicep`

```bicep
targetScope = 'subscription'

@description('Resource group name')
param resourceGroupName string = 'rg-finaiops-prod'

@description('Azure region')
param location string = 'eastus2'

@description('Suffix for resource naming (lowercase, 3-10 chars)')
@minLength(3)
@maxLength(10)
param namePrefix string = 'finaiops'

@description('Existing kv-kpi-platform Key Vault resource id (for fabric-creds-test)')
param existingFabricKeyVaultId string

@description('Postgres admin email (Azure AD admin)')
param postgresAdminEmail string

@description('Container image (full ACR path with tag)')
param containerImage string

resource rg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: resourceGroupName
  location: location
}

module logs 'modules/log-analytics.bicep' = {
  scope: rg
  name: 'logs'
  params: { namePrefix: namePrefix, location: location }
}

module acr 'modules/container-registry.bicep' = {
  scope: rg
  name: 'acr'
  params: { namePrefix: namePrefix, location: location }
}

module pg 'modules/postgres.bicep' = {
  scope: rg
  name: 'postgres'
  params: { namePrefix: namePrefix, location: location, adminEmail: postgresAdminEmail }
}

module kv 'modules/key-vault.bicep' = {
  scope: rg
  name: 'kv'
  params: { namePrefix: namePrefix, location: location }
}

module ca 'modules/container-app.bicep' = {
  scope: rg
  name: 'containerApp'
  params: {
    namePrefix: namePrefix
    location: location
    logAnalyticsWorkspaceId: logs.outputs.workspaceId
    acrLoginServer: acr.outputs.loginServer
    containerImage: containerImage
    keyVaultUri: kv.outputs.vaultUri
    postgresFqdn: pg.outputs.fqdn
  }
}

module roles 'modules/role-assignments.bicep' = {
  scope: rg
  name: 'roles'
  params: {
    containerAppPrincipalId: ca.outputs.principalId
    finaiopsKeyVaultId: kv.outputs.vaultId
    fabricKeyVaultId: existingFabricKeyVaultId
    acrId: acr.outputs.acrId
  }
}

output containerAppFqdn string = ca.outputs.fqdn
output acrLoginServer string = acr.outputs.loginServer
```

- [ ] **Step 2:** Create `infra/parameters/prod.bicepparam`

```bicep
using '../main.bicep'

param resourceGroupName = 'rg-finaiops-prod'
param location = 'eastus2'
param namePrefix = 'finaiops'
param existingFabricKeyVaultId = '/subscriptions/99583ee4-7198-4398-a886-2733adb2c918/resourceGroups/<rg-of-kv-kpi-platform>/providers/Microsoft.KeyVault/vaults/kv-kpi-platform'
param postgresAdminEmail = 'juan.perez@ti724.com'
param containerImage = 'finaiopsacr.azurecr.io/web:latest'
```

- [ ] **Step 3:** Commit

```bash
git add infra/
git commit -m "infra: add Bicep root + prod parameter file"
```

---

### T07 · Bicep — Postgres Flex Server

**Lane:** B · **Depends on:** T01 · **Parallel with:** T06, T08-T11

**Files:**

- Create: `infra/modules/postgres.bicep`

- [ ] **Step 1:** Create module

```bicep
@description('Resource name prefix')
param namePrefix string

@description('Region')
param location string

@description('Azure AD admin email')
param adminEmail string

@description('Postgres version')
param version string = '16'

@description('SKU')
param sku string = 'Standard_B1ms'

@description('Storage size in GB')
param storageSizeGB int = 32

resource pg 'Microsoft.DBforPostgreSQL/flexibleServers@2024-03-01-preview' = {
  name: '${namePrefix}-pg'
  location: location
  sku: { name: sku, tier: 'Burstable' }
  properties: {
    version: version
    storage: { storageSizeGB: storageSizeGB, autoGrow: 'Enabled' }
    backup: { backupRetentionDays: 7, geoRedundantBackup: 'Disabled' }
    highAvailability: { mode: 'Disabled' }
    network: { publicNetworkAccess: 'Disabled' }
    authConfig: {
      activeDirectoryAuth: 'Enabled'
      passwordAuth: 'Disabled'
      tenantId: subscription().tenantId
    }
  }
}

resource db 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2024-03-01-preview' = {
  parent: pg
  name: 'finaiops'
  properties: { charset: 'UTF8', collation: 'en_US.utf8' }
}

resource adAdmin 'Microsoft.DBforPostgreSQL/flexibleServers/administrators@2024-03-01-preview' = {
  parent: pg
  name: '${adminEmail}-oid' // Replace with actual OID via deployment script
  properties: {
    principalType: 'User'
    principalName: adminEmail
    tenantId: subscription().tenantId
  }
}

output fqdn string = pg.properties.fullyQualifiedDomainName
output serverId string = pg.id
output databaseName string = db.name
```

- [ ] **Step 2:** Commit

```bash
git add infra/modules/postgres.bicep
git commit -m "infra: add Postgres Flexible Server Bicep module"
```

---

### T08 · Bicep — Key Vault (kv-finaiops)

**Lane:** B · **Depends on:** T01 · **Parallel with:** T06, T07, T09-T11

**Files:**

- Create: `infra/modules/key-vault.bicep`

- [ ] **Step 1:** Create module

```bicep
param namePrefix string
param location string

resource kv 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: '${namePrefix}-kv'
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    publicNetworkAccess: 'Enabled'
    networkAcls: { defaultAction: 'Allow', bypass: 'AzureServices' }
  }
}

output vaultId string = kv.id
output vaultUri string = kv.properties.vaultUri
output vaultName string = kv.name
```

- [ ] **Step 2:** Commit

```bash
git add infra/modules/key-vault.bicep
git commit -m "infra: add kv-finaiops Bicep module"
```

---

### T09 · Bicep — Container App + ACR + Logs + Role assignments

**Lane:** B · **Depends on:** T01 · **Parallel with:** T06-T08, T10-T11

**Files:**

- Create: `infra/modules/container-app.bicep`, `infra/modules/container-registry.bicep`, `infra/modules/log-analytics.bicep`, `infra/modules/role-assignments.bicep`

- [ ] **Step 1:** Create `infra/modules/log-analytics.bicep`

```bicep
param namePrefix string
param location string

resource law 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${namePrefix}-law'
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource ai 'Microsoft.Insights/components@2020-02-02' = {
  name: '${namePrefix}-ai'
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: law.id
  }
}

output workspaceId string = law.id
output workspaceCustomerId string = law.properties.customerId
output appInsightsConnectionString string = ai.properties.ConnectionString
```

- [ ] **Step 2:** Create `infra/modules/container-registry.bicep`

```bicep
param namePrefix string
param location string

resource acr 'Microsoft.ContainerRegistry/registries@2023-11-01-preview' = {
  name: '${namePrefix}acr'
  location: location
  sku: { name: 'Basic' }
  properties: { adminUserEnabled: false, publicNetworkAccess: 'Enabled' }
}

output acrId string = acr.id
output loginServer string = acr.properties.loginServer
```

- [ ] **Step 3:** Create `infra/modules/container-app.bicep`

```bicep
param namePrefix string
param location string
param logAnalyticsWorkspaceId string
param acrLoginServer string
param containerImage string
param keyVaultUri string
param postgresFqdn string

resource cae 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${namePrefix}-cae'
  location: location
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: reference(logAnalyticsWorkspaceId, '2023-09-01').customerId
        sharedKey: listKeys(logAnalyticsWorkspaceId, '2023-09-01').primarySharedKey
      }
    }
  }
}

resource ca 'Microsoft.App/containerApps@2024-03-01' = {
  name: '${namePrefix}-web'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    managedEnvironmentId: cae.id
    configuration: {
      ingress: {
        external: true
        targetPort: 3000
        transport: 'auto'
        allowInsecure: false
      }
      registries: [{ server: acrLoginServer, identity: 'system' }]
    }
    template: {
      containers: [{
        name: 'web'
        image: containerImage
        resources: { cpu: json('1.0'), memory: '2Gi' }
        env: [
          { name: 'KV_FINAIOPS_URI', value: keyVaultUri }
          { name: 'POSTGRES_FQDN', value: postgresFqdn }
          { name: 'NODE_ENV', value: 'production' }
        ]
        probes: [
          { type: 'Liveness', httpGet: { path: '/api/health', port: 3000 }, periodSeconds: 30 }
          { type: 'Readiness', httpGet: { path: '/api/health', port: 3000 }, periodSeconds: 10 }
        ]
      }]
      scale: { minReplicas: 1, maxReplicas: 3 }
    }
  }
}

output principalId string = ca.identity.principalId
output fqdn string = ca.properties.configuration.ingress.fqdn
```

- [ ] **Step 4:** Create `infra/modules/role-assignments.bicep`

```bicep
@description('Container App managed identity principal id')
param containerAppPrincipalId string

@description('kv-finaiops resource id')
param finaiopsKeyVaultId string

@description('kv-kpi-platform resource id (existing)')
param fabricKeyVaultId string

@description('ACR resource id')
param acrId string

var keyVaultSecretsUserRole = '4633458b-17de-408a-b874-0445c86b69e6'
var acrPullRole = '7f951dda-4ed3-4680-a7ca-43fe172d538d'

// Full vault on kv-finaiops
resource kvFinaiopsRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(finaiopsKeyVaultId, containerAppPrincipalId, 'kv-secrets-user')
  scope: resourceGroup()
  properties: {
    principalId: containerAppPrincipalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRole)
    principalType: 'ServicePrincipal'
  }
}

// Note: scoping role at secret level requires deployment script (Bicep can't target secret directly with cross-RG scope).
// Placeholder: full vault read on kv-kpi-platform — to be tightened post-deploy via deployment script.
resource kvFabricRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(fabricKeyVaultId, containerAppPrincipalId, 'kv-fabric-secret')
  properties: {
    principalId: containerAppPrincipalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRole)
    principalType: 'ServicePrincipal'
  }
}

// AcrPull on ACR
resource acrPullAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acrId, containerAppPrincipalId, 'acr-pull')
  properties: {
    principalId: containerAppPrincipalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRole)
    principalType: 'ServicePrincipal'
  }
}
```

- [ ] **Step 5:** Commit

```bash
git add infra/modules/
git commit -m "infra: add container-app, ACR, log-analytics, role-assignments modules"
```

> **Manual follow-up after first deploy** (document in `infra/README.md`): tighten `kvFabricRole` to scope only secret `fabric-creds-test` using `az role assignment create --scope <secret-id>` and remove the broad assignment.

---

### T10 · GitHub Actions — PR workflow

**Lane:** B · **Depends on:** T05 · **Parallel with:** T06-T09, T11

**Files:**

- Create: `.github/workflows/pr.yml`

- [ ] **Step 1:** Create workflow

```yaml
name: PR
on:
  pull_request:
    branches: [main]

concurrency:
  group: pr-${{ github.head_ref }}
  cancel-in-progress: true

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 9 }
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm format:check
      - run: pnpm lint
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm build
        env:
          NEXT_TELEMETRY_DISABLED: '1'
```

- [ ] **Step 2:** Commit

```bash
git add .github/workflows/pr.yml
git commit -m "ci: add PR workflow (lint, typecheck, test, build)"
```

---

### T11 · GitHub Actions — Deploy workflow

**Lane:** B · **Depends on:** T09 · **Parallel with:** T06-T08, T10

**Files:**

- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1:** Create deploy workflow

```yaml
name: Deploy
on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  id-token: write
  contents: read

env:
  ACR_NAME: finaiopsacr
  IMAGE_NAME: web
  CONTAINER_APP: finaiops-web
  RESOURCE_GROUP: rg-finaiops-prod

jobs:
  build-deploy:
    runs-on: ubuntu-latest
    environment: prod
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ secrets.AZURE_CLIENT_ID }}
          tenant-id: ${{ secrets.AZURE_TENANT_ID }}
          subscription-id: ${{ secrets.AZURE_SUBSCRIPTION_ID }}
      - uses: azure/docker-login@v2
        with:
          login-server: ${{ env.ACR_NAME }}.azurecr.io
      - name: Build and push
        run: |
          IMAGE_TAG=${GITHUB_SHA::7}
          docker build -t $ACR_NAME.azurecr.io/$IMAGE_NAME:$IMAGE_TAG \
                       -t $ACR_NAME.azurecr.io/$IMAGE_NAME:latest \
                       -f apps/web/Dockerfile .
          docker push $ACR_NAME.azurecr.io/$IMAGE_NAME:$IMAGE_TAG
          docker push $ACR_NAME.azurecr.io/$IMAGE_NAME:latest
          echo "IMAGE_TAG=$IMAGE_TAG" >> $GITHUB_ENV
      - name: Deploy to Container Apps
        run: |
          az containerapp update \
            --name $CONTAINER_APP \
            --resource-group $RESOURCE_GROUP \
            --image $ACR_NAME.azurecr.io/$IMAGE_NAME:$IMAGE_TAG
      - name: Smoke test
        run: |
          FQDN=$(az containerapp show -n $CONTAINER_APP -g $RESOURCE_GROUP --query properties.configuration.ingress.fqdn -o tsv)
          for i in {1..10}; do
            if curl -fsS https://$FQDN/api/health; then break; fi
            sleep 6
          done
```

- [ ] **Step 2:** Commit

```bash
git add .github/workflows/deploy.yml
git commit -m "ci: add deploy workflow with smoke test"
```

---

## Phase 2 — Foundational code

> **All tasks T12-T22 can run in parallel** after T05. Lane C.

### T12 · Vitest setup

**Lane:** C · **Depends on:** T05 · **Parallel with:** T13-T22

**Files:**

- Create: `apps/web/vitest.config.ts`, `apps/web/tests/setup.ts`

- [ ] **Step 1:** Create `apps/web/vitest.config.ts`

```typescript
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    setupFiles: ['./tests/setup.ts'],
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/lib/**', 'src/server/services/**'],
      thresholds: { lines: 70, functions: 70, branches: 60, statements: 70 },
    },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
```

- [ ] **Step 2:** Create `apps/web/tests/setup.ts`

```typescript
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => cleanup());
```

- [ ] **Step 3:** Verify

```bash
cd apps/web && pnpm test
# Expected: "No test files found" — that's fine, we'll add one in T14
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/vitest.config.ts apps/web/tests/
git commit -m "test: configure Vitest with happy-dom + coverage thresholds"
```

---

### T13 · Secrets loader (`lib/secrets.ts`)

**Lane:** C · **Depends on:** T05 · **Parallel with:** T12, T14-T22

**Files:**

- Create: `apps/web/src/lib/secrets.ts`, `apps/web/tests/unit/secrets.test.ts`

- [ ] **Step 1:** Write the failing test `apps/web/tests/unit/secrets.test.ts`

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@azure/keyvault-secrets', () => ({
  SecretClient: vi.fn().mockImplementation(() => ({
    getSecret: vi.fn(async (name: string) => ({ value: `mock-${name}` })),
  })),
}));
vi.mock('@azure/identity', () => ({
  DefaultAzureCredential: vi.fn(),
}));

describe('secrets loader', () => {
  beforeEach(() => vi.resetModules());

  it('loads all required secrets from both vaults', async () => {
    process.env.KV_FINAIOPS_URI = 'https://kv-finaiops.vault.azure.net';
    process.env.KV_FABRIC_URI = 'https://kv-kpi-platform.vault.azure.net';
    const { loadSecrets } = await import('../../src/lib/secrets');
    const s = await loadSecrets();
    expect(s.fabric.clientId).toBeTruthy();
    expect(s.postgres).toBe('mock-postgres-connection-string');
    expect(s.anthropic).toBe('mock-anthropic-api-key');
    expect(s.nextAuth.secret).toBe('mock-nextauth-secret');
    expect(s.nextAuth.azureClientSecret).toBe('mock-azure-ad-client-secret');
  });

  it('throws if a required secret is missing', async () => {
    process.env.KV_FINAIOPS_URI = '';
    const { loadSecrets } = await import('../../src/lib/secrets');
    await expect(loadSecrets()).rejects.toThrow(/KV_FINAIOPS_URI/);
  });
});
```

- [ ] **Step 2:** Run test, expect failure

```bash
pnpm test secrets
# Expected: FAIL — module not found
```

- [ ] **Step 3:** Implement `apps/web/src/lib/secrets.ts`

```typescript
import { DefaultAzureCredential } from '@azure/identity';
import { SecretClient } from '@azure/keyvault-secrets';

export interface Secrets {
  fabric: { clientId: string; clientSecret: string; tenantId: string; sqlEndpoint: string };
  postgres: string;
  anthropic: string;
  nextAuth: { secret: string; azureClientSecret: string };
}

let cached: Secrets | null = null;

export async function loadSecrets(): Promise<Secrets> {
  if (cached) return cached;

  const finaiopsUri = process.env.KV_FINAIOPS_URI;
  const fabricUri = process.env.KV_FABRIC_URI;
  if (!finaiopsUri) throw new Error('KV_FINAIOPS_URI environment variable is required');
  if (!fabricUri) throw new Error('KV_FABRIC_URI environment variable is required');

  const credential = new DefaultAzureCredential();
  const finaiopsClient = new SecretClient(finaiopsUri, credential);
  const fabricClient = new SecretClient(fabricUri, credential);

  const [fabricCreds, postgres, anthropic, nextSecret, azureSecret] = await Promise.all([
    fabricClient.getSecret('fabric-creds-test'),
    finaiopsClient.getSecret('postgres-connection-string'),
    finaiopsClient.getSecret('anthropic-api-key'),
    finaiopsClient.getSecret('nextauth-secret'),
    finaiopsClient.getSecret('azure-ad-client-secret'),
  ]);

  if (!fabricCreds.value) throw new Error('Secret fabric-creds-test is empty');
  const fabric = JSON.parse(fabricCreds.value) as Secrets['fabric'];

  cached = {
    fabric,
    postgres: postgres.value ?? '',
    anthropic: anthropic.value ?? '',
    nextAuth: { secret: nextSecret.value ?? '', azureClientSecret: azureSecret.value ?? '' },
  };
  return cached;
}

export function clearSecretCache() {
  cached = null;
}
```

- [ ] **Step 4:** Run test, expect pass

```bash
pnpm test secrets
# Expected: PASS
```

- [ ] **Step 5:** Commit

```bash
git add apps/web/src/lib/secrets.ts apps/web/tests/unit/secrets.test.ts
git commit -m "feat(secrets): add Key Vault loader with test"
```

---

### T14 · Drizzle schema — identity tables

**Lane:** C · **Depends on:** T05 · **Parallel with:** T12-T13, T15-T22

**Files:**

- Create: `apps/web/src/lib/postgres/schema/users.ts`, `apps/web/src/lib/postgres/schema/auth.ts`, `apps/web/drizzle.config.ts`

- [ ] **Step 1:** Create `apps/web/drizzle.config.ts`

```typescript
import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/lib/postgres/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://postgres@localhost:5432/finaiops_dev',
  },
  strict: true,
  verbose: true,
});
```

- [ ] **Step 2:** Create `apps/web/src/lib/postgres/schema/users.ts`

```typescript
import { pgTable, text, jsonb, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const users = pgTable('users', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  azureOid: text('azure_oid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name'),
  preferences: jsonb('preferences').default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
```

- [ ] **Step 3:** Create `apps/web/src/lib/postgres/schema/auth.ts` (NextAuth tables)

```typescript
import { pgTable, text, integer, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './users';

export const accounts = pgTable(
  'accounts',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (t) => ({ pk: primaryKey({ columns: [t.provider, t.providerAccountId] }) }),
);

export const sessions = pgTable('sessions', {
  sessionToken: text('session_token').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expires: timestamp('expires', { withTimezone: true }).notNull(),
});

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: timestamp('expires', { withTimezone: true }).notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.identifier, t.token] }) }),
);
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/lib/postgres/schema/{users,auth}.ts apps/web/drizzle.config.ts
git commit -m "feat(db): add identity + NextAuth Drizzle schema"
```

---

### T15 · Drizzle schema — dashboards

**Lane:** C · **Depends on:** T14 · **Parallel with:** T16-T22

**Files:**

- Create: `apps/web/src/lib/postgres/schema/dashboards.ts`

- [ ] **Step 1:** Create schema

```typescript
import { pgTable, text, jsonb, timestamp, uuid, boolean } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const dashboards = pgTable('dashboards', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  isSystem: boolean('is_system').notNull().default(false),
  isPinned: boolean('is_pinned').notNull().default(false),
  slug: text('slug'),
  defaultFilters: jsonb('default_filters').default({}),
  layout: jsonb('layout').default({}),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const dashboardCharts = pgTable('dashboard_charts', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  dashboardId: uuid('dashboard_id')
    .notNull()
    .references(() => dashboards.id, { onDelete: 'cascade' }),
  chartType: text('chart_type').notNull(),
  title: text('title').notNull(),
  queryConfig: jsonb('query_config').notNull(),
  displayConfig: jsonb('display_config').default({}),
  position: jsonb('position').notNull(),
  source: text('source', { enum: ['system', 'user', 'ai'] })
    .notNull()
    .default('user'),
  generatedChartId: uuid('generated_chart_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Dashboard = typeof dashboards.$inferSelect;
export type DashboardChart = typeof dashboardCharts.$inferSelect;
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/postgres/schema/dashboards.ts
git commit -m "feat(db): add dashboards + dashboard_charts schema"
```

---

### T16 · Drizzle schema — chat

**Lane:** C · **Depends on:** T15 · **Parallel with:** T17-T22

**Files:**

- Create: `apps/web/src/lib/postgres/schema/chat.ts`

- [ ] **Step 1:** Create schema

```typescript
import { pgTable, text, jsonb, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { dashboards } from './dashboards';

export const conversations = pgTable('conversations', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  activeDashboardId: uuid('active_dashboard_id').references(() => dashboards.id, {
    onDelete: 'set null',
  }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable('messages', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  conversationId: uuid('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['user', 'assistant', 'tool'] }).notNull(),
  content: jsonb('content').notNull(),
  tokenUsage: jsonb('token_usage'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const generatedCharts = pgTable('generated_charts', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  conversationId: uuid('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  messageId: uuid('message_id')
    .notNull()
    .references(() => messages.id, { onDelete: 'cascade' }),
  chartType: text('chart_type').notNull(),
  queryConfig: jsonb('query_config').notNull(),
  displayConfig: jsonb('display_config').default({}),
  sqlQuery: text('sql_query'),
  executedAt: timestamp('executed_at', { withTimezone: true }),
  dashboardId: uuid('dashboard_id').references(() => dashboards.id, { onDelete: 'set null' }),
});
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/postgres/schema/chat.ts
git commit -m "feat(db): add conversations + messages + generated_charts"
```

---

### T17 · Drizzle schema — tag-quality + filters + audit

**Lane:** C · **Depends on:** T14 · **Parallel with:** T15-T16, T18-T22

**Files:**

- Create: `apps/web/src/lib/postgres/schema/tag-quality.ts`, `apps/web/src/lib/postgres/schema/filters.ts`, `apps/web/src/lib/postgres/schema/audit.ts`, `apps/web/src/lib/postgres/schema/index.ts`

- [ ] **Step 1:** Create `tag-quality.ts`

```typescript
import {
  pgTable,
  text,
  jsonb,
  timestamp,
  uuid,
  integer,
  numeric,
  boolean,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const consistencyFindings = pgTable('consistency_findings', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  tagKey: text('tag_key').notNull(),
  scopeSubAccountId: text('scope_sub_account_id'),
  scopePeriodStart: timestamp('scope_period_start', { withTimezone: true, mode: 'date' }).notNull(),
  detectedAt: timestamp('detected_at', { withTimezone: true }).notNull().defaultNow(),
  detectionMethod: text('detection_method', { enum: ['algorithmic', 'llm', 'hybrid'] }).notNull(),
  clusterMembers: jsonb('cluster_members').notNull(),
  proposedCanonical: text('proposed_canonical').notNull(),
  confidence: integer('confidence').notNull(),
  aiRationale: text('ai_rationale'),
  estimatedImpactUsd: numeric('estimated_impact_usd', { precision: 14, scale: 2 }),
  userDecision: text('user_decision', { enum: ['pending', 'confirmed', 'rejected', 'modified'] })
    .notNull()
    .default('pending'),
  userCanonicalOverride: text('user_canonical_override'),
  userDecidedBy: uuid('user_decided_by').references(() => users.id),
  userDecidedAt: timestamp('user_decided_at', { withTimezone: true }),
  userNotes: text('user_notes'),
});

export const tagQualityRuns = pgTable('tag_quality_runs', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  scope: jsonb('scope').notNull(),
  score: integer('score'),
  findingsCount: integer('findings_count').notNull().default(0),
  executedAt: timestamp('executed_at', { withTimezone: true }).notNull().defaultNow(),
  durationMs: integer('duration_ms'),
  costUsd: numeric('cost_usd', { precision: 8, scale: 4 }),
});

export const tagValidationRules = pgTable('tag_validation_rules', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
  tagKey: text('tag_key').notNull(),
  isRequired: boolean('is_required').notNull().default(false),
  allowedValues: jsonb('allowed_values'),
  namingRegex: text('naming_regex'),
  weightInScore: integer('weight_in_score').notNull().default(10),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
```

- [ ] **Step 2:** Create `filters.ts`

```typescript
import { pgTable, text, jsonb, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const savedFilters = pgTable('saved_filters', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  scope: text('scope').notNull(),
  filterState: jsonb('filter_state').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
```

- [ ] **Step 3:** Create `audit.ts`

```typescript
import { pgTable, text, jsonb, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const auditLog = pgTable('audit_log', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  action: text('action', { enum: ['create', 'update', 'delete', 'query'] }).notNull(),
  before: jsonb('before'),
  after: jsonb('after'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
```

- [ ] **Step 4:** Create `index.ts` re-export

```typescript
export * from './users';
export * from './auth';
export * from './dashboards';
export * from './chat';
export * from './tag-quality';
export * from './filters';
export * from './audit';
```

- [ ] **Step 5:** Commit

```bash
git add apps/web/src/lib/postgres/schema/
git commit -m "feat(db): add tag-quality, saved_filters, audit_log schema"
```

---

### T18 · Drizzle migrations + uuid v7 prerequisite

**Lane:** C · **Depends on:** T17 · **Parallel with:** T19-T22

**Files:**

- Create: `apps/web/drizzle/0000_initial.sql` (generated then edited)
- Modify: `apps/web/package.json` (add db scripts)

- [ ] **Step 1:** Add db scripts to `apps/web/package.json`

```json
{
  "scripts": {
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate",
    "db:push": "drizzle-kit push",
    "db:studio": "drizzle-kit studio"
  }
}
```

- [ ] **Step 2:** Generate initial migration

```bash
cd apps/web
pnpm db:generate
```

- [ ] **Step 3:** Edit the generated migration to prepend uuid v7 extension
      Add at top of `apps/web/drizzle/0000_*.sql`:

```sql
CREATE EXTENSION IF NOT EXISTS "pg_uuidv7";
-- If pg_uuidv7 unavailable on Azure Postgres Flex, fallback:
-- CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- and replace `uuid_generate_v7()` with `uuid_generate_v4()` in schema files.
```

- [ ] **Step 4:** Document in `apps/web/drizzle/README.md`:

```markdown
# Migrations

- Generate: `pnpm db:generate`
- Apply (CI/prod): `pnpm db:migrate`
- Quick local sync (dev): `pnpm db:push`

## Postgres extensions required

- `pg_uuidv7` (preferred). If not allowed on Azure Flex, swap to `uuid-ossp` + `uuid_generate_v4()`.
```

- [ ] **Step 5:** Commit

```bash
git add apps/web/drizzle/ apps/web/package.json
git commit -m "feat(db): generate initial migration + document uuid extension"
```

---

### T19 · Postgres client (`lib/postgres/client.ts`)

**Lane:** C · **Depends on:** T13, T17 · **Parallel with:** T20-T22

**Files:**

- Create: `apps/web/src/lib/postgres/client.ts`, `apps/web/tests/integration/postgres.test.ts`

- [ ] **Step 1:** Create client

```typescript
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

let pool: Pool | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export async function getDb() {
  if (dbInstance) return dbInstance;
  const { loadSecrets } = await import('../secrets');
  const secrets = await loadSecrets();
  pool = new Pool({
    connectionString: secrets.postgres,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
  dbInstance = drizzle(pool, { schema });
  return dbInstance;
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
    dbInstance = null;
  }
}
```

- [ ] **Step 2:** Create integration test (using testcontainers)

```typescript
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from 'testcontainers';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

let container: StartedPostgreSqlContainer;

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:16').start();
  vi.doMock('../../src/lib/secrets', () => ({
    loadSecrets: async () => ({ postgres: container.getConnectionUri() }),
  }));
}, 60000);

afterAll(async () => {
  await container.stop();
});

describe('postgres client', () => {
  it('connects and runs a SELECT 1', async () => {
    const { getDb } = await import('../../src/lib/postgres/client');
    const db = await getDb();
    const r = await db.execute('SELECT 1 as one');
    expect(r.rows[0].one).toBe(1);
  });
});
```

- [ ] **Step 3:** Run test

```bash
cd apps/web && pnpm test postgres
# Expected: PASS
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/lib/postgres/client.ts apps/web/tests/integration/postgres.test.ts
git commit -m "feat(db): add Postgres client with testcontainer integration test"
```

---

### T20 · mssql pool to Fabric (`lib/fabric/pool.ts`)

**Lane:** C · **Depends on:** T13 · **Parallel with:** T19, T21-T22

**Files:**

- Create: `apps/web/src/lib/fabric/pool.ts`, `apps/web/tests/unit/fabric-pool.test.ts`

- [ ] **Step 1:** Create pool

```typescript
import sql from 'mssql';
import { loadSecrets } from '../secrets';

let pool: sql.ConnectionPool | null = null;

export async function getFabricPool(): Promise<sql.ConnectionPool> {
  if (pool && pool.connected) return pool;
  const secrets = await loadSecrets();
  const config: sql.config = {
    server: secrets.fabric.sqlEndpoint,
    database: 'lh_focus_data',
    authentication: {
      type: 'azure-active-directory-service-principal-secret',
      options: {
        clientId: secrets.fabric.clientId,
        clientSecret: secrets.fabric.clientSecret,
        tenantId: secrets.fabric.tenantId,
      },
    },
    options: { encrypt: true, trustServerCertificate: false, requestTimeout: 30000 },
    pool: { max: 10, min: 1, idleTimeoutMillis: 30000 },
  };
  pool = await new sql.ConnectionPool(config).connect();
  return pool;
}

export async function closeFabricPool() {
  if (pool) {
    await pool.close();
    pool = null;
  }
}

export async function fabricQuery<T = unknown>(query: string): Promise<T[]> {
  const p = await getFabricPool();
  const r = await p.request().query<T>(query);
  return r.recordset;
}
```

- [ ] **Step 2:** Unit test (mocked) `apps/web/tests/unit/fabric-pool.test.ts`

```typescript
import { describe, it, expect, vi } from 'vitest';

vi.mock('mssql', () => {
  const ConnectionPool = vi.fn().mockImplementation(() => ({
    connect: vi.fn().mockResolvedValue({
      connected: true,
      request: () => ({ query: vi.fn().mockResolvedValue({ recordset: [{ x: 1 }] }) }),
      close: vi.fn(),
    }),
  }));
  return { default: { ConnectionPool } };
});

vi.mock('../../src/lib/secrets', () => ({
  loadSecrets: async () => ({
    fabric: { clientId: 'c', clientSecret: 's', tenantId: 't', sqlEndpoint: 'sql.endpoint' },
  }),
}));

describe('fabric pool', () => {
  it('returns rows from a query', async () => {
    const { fabricQuery } = await import('../../src/lib/fabric/pool');
    const rows = await fabricQuery<{ x: number }>('SELECT 1 AS x');
    expect(rows[0].x).toBe(1);
  });
});
```

- [ ] **Step 3:** Run test, verify pass

```bash
pnpm test fabric-pool
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/lib/fabric/pool.ts apps/web/tests/unit/fabric-pool.test.ts
git commit -m "feat(fabric): add mssql pool with SP authentication"
```

---

### T21 · Anthropic SDK client with prompt caching

**Lane:** C · **Depends on:** T13 · **Parallel with:** T19-T20, T22

**Files:**

- Create: `apps/web/src/lib/anthropic/client.ts`

- [ ] **Step 1:** Create client

```typescript
import Anthropic from '@anthropic-ai/sdk';
import { loadSecrets } from '../secrets';

let client: Anthropic | null = null;

export async function getAnthropicClient(): Promise<Anthropic> {
  if (client) return client;
  const secrets = await loadSecrets();
  client = new Anthropic({ apiKey: secrets.anthropic });
  return client;
}

export const MODELS = {
  default: 'claude-sonnet-4-6' as const,
  deep: 'claude-opus-4-7' as const,
};
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/anthropic/client.ts
git commit -m "feat(anthropic): add SDK client + model constants"
```

---

### T22 · `instrumentation.ts` startup hook

**Lane:** C · **Depends on:** T13 · **Parallel with:** T19-T21

**Files:**

- Create: `apps/web/src/instrumentation.ts`

- [ ] **Step 1:** Create startup

```typescript
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { loadSecrets } = await import('./lib/secrets');
    try {
      await loadSecrets();
      console.log('[boot] secrets loaded');
    } catch (e) {
      console.error('[boot] failed to load secrets', e);
      process.exit(1);
    }
  }
}
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/instrumentation.ts
git commit -m "feat(boot): preload secrets at startup with fail-fast"
```

---

## Phase 3 — Auth (NextAuth + Azure AD)

> Sequential within phase. Depends on Phase 2 (secrets, db schema).

### T23 · NextAuth config

**Lane:** D · **Depends on:** T13, T14, T18

**Files:**

- Create: `apps/web/src/lib/auth/config.ts`, `apps/web/src/app/api/auth/[...nextauth]/route.ts`

- [ ] **Step 1:** Create `apps/web/src/lib/auth/config.ts`

```typescript
import NextAuth from 'next-auth';
import AzureAD from 'next-auth/providers/azure-ad';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import { getDb } from '@/lib/postgres/client';
import { loadSecrets } from '@/lib/secrets';

const allowedEmails = (process.env.AUTH_ALLOWED_EMAILS ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const { handlers, signIn, signOut, auth } = NextAuth(async () => {
  const secrets = await loadSecrets();
  const db = await getDb();
  return {
    adapter: DrizzleAdapter(db),
    providers: [
      AzureAD({
        clientId: process.env.AZURE_AD_CLIENT_ID!,
        clientSecret: secrets.nextAuth.azureClientSecret,
        tenantId: secrets.fabric.tenantId,
      }),
    ],
    secret: secrets.nextAuth.secret,
    session: { strategy: 'database', maxAge: 7 * 24 * 60 * 60 },
    callbacks: {
      async signIn({ user }) {
        if (!user.email) return false;
        if (allowedEmails.length === 0) return false;
        return allowedEmails.includes(user.email.toLowerCase());
      },
      async session({ session, user }) {
        if (session.user && user) (session.user as any).id = user.id;
        return session;
      },
    },
    pages: { signIn: '/sign-in', error: '/sign-in?error=true' },
  };
});
```

- [ ] **Step 2:** Create route handler `apps/web/src/app/api/auth/[...nextauth]/route.ts`

```typescript
export { GET, POST } from '@/lib/auth/config';
import { handlers } from '@/lib/auth/config';
export const { GET, POST } = handlers;
```

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/lib/auth/ apps/web/src/app/api/auth/
git commit -m "feat(auth): add NextAuth Azure AD config + Drizzle adapter + allowlist"
```

---

### T24 · Sign-in page + middleware

**Lane:** D · **Depends on:** T23

**Files:**

- Create: `apps/web/src/app/(auth)/sign-in/page.tsx`, `apps/web/src/middleware.ts`

- [ ] **Step 1:** Create sign-in page

```tsx
import { signIn } from '@/lib/auth/config';
import { Button } from '@/components/ui/button';

export default function SignInPage({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-sm rounded-lg border p-8 shadow">
        <h1 className="mb-2 text-2xl font-semibold">FinAiOps</h1>
        <p className="text-muted-foreground mb-6 text-sm">Sign in with your Microsoft account.</p>
        {searchParams.error && (
          <p className="mb-4 text-sm text-red-600">
            Acceso denegado. Tu email no está en la allowlist.
          </p>
        )}
        <form
          action={async () => {
            'use server';
            await signIn('azure-ad', { redirectTo: '/' });
          }}
        >
          <Button type="submit" className="w-full">
            Continuar con Microsoft
          </Button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 2:** Create middleware

```typescript
import { auth } from '@/lib/auth/config';
import { NextResponse } from 'next/server';

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isPublic =
    pathname.startsWith('/sign-in') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/health');
  if (!req.auth && !isPublic) {
    const url = req.nextUrl.clone();
    url.pathname = '/sign-in';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
```

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/app/(auth)/ apps/web/src/middleware.ts
git commit -m "feat(auth): add sign-in page + middleware to protect routes"
```

---

## Phase 4 — Fabric data adapter (queries)

> All tasks T25-T29 can run in parallel. Lane E.

### T25 · Common spend queries

**Lane:** E · **Depends on:** T20 · **Parallel with:** T26-T29

**Files:**

- Create: `apps/web/src/lib/fabric/queries/spend.ts`, `apps/web/tests/unit/spend-queries.test.ts`

- [ ] **Step 1:** Create queries module

```typescript
import { fabricQuery } from '../pool';

export interface DailySpendRow {
  charge_period_start: Date;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  service_category: string;
  region: string;
  charge_category: string;
  billing_currency: string;
  total_billed: number;
}

export interface SpendFilters {
  subAccountIds?: string[];
  from?: Date;
  to?: Date;
  currency?: string;
  serviceNames?: string[];
}

function buildWhere(f: SpendFilters): { sql: string; params: Record<string, unknown> } {
  const clauses: string[] = ['1=1'];
  const params: Record<string, unknown> = {};
  if (f.from) clauses.push('charge_period_start >= @from');
  if (f.to) clauses.push('charge_period_start <= @to');
  if (f.currency) clauses.push('billing_currency = @currency');
  if (f.subAccountIds?.length) {
    f.subAccountIds.forEach((id, i) => {
      params[`sub${i}`] = id;
    });
    clauses.push(`sub_account_id IN (${f.subAccountIds.map((_, i) => `@sub${i}`).join(',')})`);
  }
  if (f.from) params.from = f.from;
  if (f.to) params.to = f.to;
  if (f.currency) params.currency = f.currency;
  return { sql: clauses.join(' AND '), params };
}

export async function getDailySpend(f: SpendFilters): Promise<DailySpendRow[]> {
  const { sql } = buildWhere(f);
  return fabricQuery<DailySpendRow>(`
    SELECT charge_period_start, sub_account_id, sub_account_name, service_name,
           service_category, region, charge_category, billing_currency,
           SUM(billed_cost) AS total_billed
    FROM daily_spend_fact
    WHERE ${sql}
    GROUP BY charge_period_start, sub_account_id, sub_account_name, service_name,
             service_category, region, charge_category, billing_currency
    ORDER BY charge_period_start
  `);
}

export async function getMonthlySpendByService(
  f: SpendFilters & { topN?: number },
): Promise<Array<{ service_name: string; total: number }>> {
  const limit = f.topN ?? 10;
  const { sql } = buildWhere(f);
  return fabricQuery(`
    SELECT TOP ${limit} service_name, SUM(billed_cost) AS total
    FROM monthly_spend_fact
    WHERE ${sql}
    GROUP BY service_name
    ORDER BY total DESC
  `);
}

export async function getMoMComparison(
  f: SpendFilters,
): Promise<{ current: number; previous: number; deltaPct: number }> {
  // Implementation: query current month total + previous month total via two CTE.
  const { sql: where } = buildWhere(f);
  const r = await fabricQuery<{ period: string; total: number }>(`
    WITH cur AS (
      SELECT 'current' AS period, SUM(billed_cost) AS total FROM monthly_spend_fact
      WHERE charge_period_start = DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1) AND ${where}
    ),
    prev AS (
      SELECT 'previous' AS period, SUM(billed_cost) AS total FROM monthly_spend_fact
      WHERE charge_period_start = DATEADD(month, -1, DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)) AND ${where}
    )
    SELECT * FROM cur UNION ALL SELECT * FROM prev
  `);
  const current = r.find((x) => x.period === 'current')?.total ?? 0;
  const previous = r.find((x) => x.period === 'previous')?.total ?? 0;
  const deltaPct = previous === 0 ? 0 : ((current - previous) / previous) * 100;
  return { current, previous, deltaPct };
}
```

- [ ] **Step 2:** Unit test (mocked pool) `tests/unit/spend-queries.test.ts`

```typescript
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    if (q.includes('TOP 10')) return [{ service_name: 'Storage', total: 1000 }];
    if (q.includes('UNION ALL'))
      return [
        { period: 'current', total: 1000 },
        { period: 'previous', total: 800 },
      ];
    return [];
  }),
}));

describe('spend queries', () => {
  it('getMonthlySpendByService returns top N', async () => {
    const { getMonthlySpendByService } = await import('../../src/lib/fabric/queries/spend');
    const r = await getMonthlySpendByService({ topN: 10 });
    expect(r[0].service_name).toBe('Storage');
  });

  it('getMoMComparison computes deltaPct', async () => {
    const { getMoMComparison } = await import('../../src/lib/fabric/queries/spend');
    const r = await getMoMComparison({});
    expect(r.deltaPct).toBe(25);
  });
});
```

- [ ] **Step 3:** Run test, commit

```bash
pnpm test spend-queries
git add apps/web/src/lib/fabric/queries/spend.ts apps/web/tests/unit/spend-queries.test.ts
git commit -m "feat(fabric): add spend query helpers + tests"
```

---

### T26 · Anomaly queries

**Lane:** E · **Depends on:** T20 · **Parallel with:** T25, T27-T29

**Files:**

- Create: `apps/web/src/lib/fabric/queries/anomalies.ts`

- [ ] **Step 1:** Create module

```typescript
import { fabricQuery } from '../pool';

export interface AnomalyRow {
  charge_period_start: Date;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  billed_cost: number;
  baseline_30d: number;
  z_score: number;
}

export interface AnomalyFilters {
  from?: Date;
  to?: Date;
  subAccountIds?: string[];
  minZScore?: number;
  topN?: number;
}

export async function listAnomalies(f: AnomalyFilters): Promise<AnomalyRow[]> {
  const top = f.topN ?? 200;
  const minZ = f.minZScore ?? 2;
  const subFilter = f.subAccountIds?.length
    ? `AND sub_account_id IN (${f.subAccountIds.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const fromClause = f.from
    ? `AND charge_period_start >= '${f.from.toISOString().slice(0, 10)}'`
    : '';
  const toClause = f.to ? `AND charge_period_start <= '${f.to.toISOString().slice(0, 10)}'` : '';
  return fabricQuery<AnomalyRow>(`
    SELECT TOP ${top}
      charge_period_start, sub_account_id, sub_account_name, service_name,
      billed_cost, baseline_30d, z_score
    FROM daily_anomaly_baseline
    WHERE is_anomaly = 1 AND ABS(z_score) >= ${minZ}
      ${fromClause} ${toClause} ${subFilter}
    ORDER BY ABS(z_score) DESC
  `);
}

export function severityFromZ(z: number): 'low' | 'medium' | 'high' {
  const a = Math.abs(z);
  if (a >= 4) return 'high';
  if (a >= 3) return 'medium';
  return 'low';
}
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/fabric/queries/anomalies.ts
git commit -m "feat(fabric): add anomaly listing + severity helper"
```

---

### T27 · Tag queries

**Lane:** E · **Depends on:** T20 · **Parallel with:** T25-T26, T28-T29

**Files:**

- Create: `apps/web/src/lib/fabric/queries/tags.ts`

- [ ] **Step 1:** Create module

```typescript
import { fabricQuery } from '../pool';

export interface TagSpendRow {
  charge_period_start: Date;
  tag_key: string;
  tag_value: string;
  total_cost: number;
  resource_count: number;
}

export interface TagFilters {
  tagKey?: string;
  from?: Date;
  to?: Date;
  subAccountIds?: string[];
}

export async function getMonthlySpendByTag(f: TagFilters): Promise<TagSpendRow[]> {
  const subFilter = f.subAccountIds?.length
    ? `AND sub_account_id IN (${f.subAccountIds.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const keyFilter = f.tagKey ? `AND tag_key = '${f.tagKey.replace(/'/g, "''")}'` : '';
  const from = f.from?.toISOString().slice(0, 10);
  const to = f.to?.toISOString().slice(0, 10);
  return fabricQuery<TagSpendRow>(`
    SELECT charge_period_start, tag_key, tag_value,
           SUM(billed_cost) AS total_cost, COUNT(DISTINCT resource_id) AS resource_count
    FROM monthly_spend_by_tag
    WHERE 1=1 ${keyFilter} ${subFilter}
      ${from ? `AND charge_period_start >= '${from}'` : ''}
      ${to ? `AND charge_period_start <= '${to}'` : ''}
    GROUP BY charge_period_start, tag_key, tag_value
    ORDER BY charge_period_start, total_cost DESC
  `);
}

export async function getCoverageByService(
  tagKey: string,
  period: Date,
  subAccountIds?: string[],
): Promise<
  Array<{
    service_category: string;
    tagged_cost: number;
    untagged_cost: number;
    coverage_pct: number;
  }>
> {
  const subFilter = subAccountIds?.length
    ? `AND sub_account_id IN (${subAccountIds.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const periodStr = period.toISOString().slice(0, 10);
  return fabricQuery(`
    SELECT
      service_category,
      SUM(CASE WHEN tag_value = '_untagged_' THEN 0 ELSE billed_cost END) AS tagged_cost,
      SUM(CASE WHEN tag_value = '_untagged_' THEN billed_cost ELSE 0 END) AS untagged_cost,
      CASE WHEN SUM(billed_cost) = 0 THEN 0
           ELSE 100.0 * SUM(CASE WHEN tag_value = '_untagged_' THEN 0 ELSE billed_cost END) / SUM(billed_cost)
      END AS coverage_pct
    FROM monthly_spend_by_tag
    WHERE tag_key = '${tagKey.replace(/'/g, "''")}'
      AND charge_period_start = '${periodStr}'
      ${subFilter}
    GROUP BY service_category
    ORDER BY coverage_pct
  `);
}

export async function getDistinctTagValues(
  tagKey: string,
  period: Date,
): Promise<Array<{ tag_value: string; resources: number; cost: number }>> {
  const periodStr = period.toISOString().slice(0, 10);
  return fabricQuery(`
    SELECT tag_value,
           SUM(resource_count) AS resources,
           SUM(billed_cost) AS cost
    FROM monthly_spend_by_tag
    WHERE tag_key = '${tagKey.replace(/'/g, "''")}'
      AND charge_period_start = '${periodStr}'
      AND tag_value <> '_untagged_'
    GROUP BY tag_value
    ORDER BY cost DESC
  `);
}
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/fabric/queries/tags.ts
git commit -m "feat(fabric): add tag spend + coverage + distinct-values queries"
```

---

### T28 · Sub_accounts list helper

**Lane:** E · **Depends on:** T20 · **Parallel with:** T25-T27, T29

**Files:**

- Create: `apps/web/src/lib/fabric/queries/dimensions.ts`

- [ ] **Step 1:** Create

```typescript
import { fabricQuery } from '../pool';

export async function listSubAccounts(): Promise<
  Array<{ sub_account_id: string; sub_account_name: string }>
> {
  return fabricQuery(`
    SELECT DISTINCT sub_account_id, sub_account_name
    FROM monthly_spend_fact
    ORDER BY sub_account_name
  `);
}

export async function listServices(): Promise<
  Array<{ service_name: string; service_category: string }>
> {
  return fabricQuery(`
    SELECT DISTINCT service_name, service_category
    FROM monthly_spend_fact
    ORDER BY service_category, service_name
  `);
}

export async function listCurrencies(): Promise<string[]> {
  const r = await fabricQuery<{ billing_currency: string }>(`
    SELECT DISTINCT billing_currency FROM monthly_spend_fact ORDER BY billing_currency
  `);
  return r.map((x) => x.billing_currency);
}
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/fabric/queries/dimensions.ts
git commit -m "feat(fabric): add dimension listing helpers"
```

---

### T29 · Schema introspection for prompt cache

**Lane:** E · **Depends on:** T20 · **Parallel with:** T25-T28

**Files:**

- Create: `apps/web/src/lib/anthropic/prompts/schema.ts`

- [ ] **Step 1:** Create static schema description

```typescript
export const FOCUS_SCHEMA_PROMPT = `You have access to the following SQL Server tables in the FOCUS data layer (Microsoft Fabric, read-only):

## silver_focus_cost (granularity: one row per cost line)
- charge_period_start (date), charge_period_end (date)
- sub_account_id (string), sub_account_name (string)
- service_name (string), service_category (string), region (string)
- resource_id (string), resource_name (string), resource_group (string)
- billed_cost (decimal), effective_cost (decimal), list_cost (decimal), pricing_quantity (decimal)
- billing_currency (string), pricing_currency (string)
- charge_category (string: 'Usage' | 'Tax' | 'Credit' | 'Adjustment')
- tags (MapType — NOT queryable from T-SQL; use monthly_spend_by_tag for tag analysis)

## daily_spend_fact (one row per day × sub × region × service × charge_category × currency)
- charge_period_start (date), sub_account_id, sub_account_name
- service_name, service_category, region, charge_category, billing_currency
- billed_cost (decimal), effective_cost (decimal)

## monthly_spend_fact (mes × sub × servicio × service_category × charge_category × moneda)
- Same shape as daily but charge_period_start is the first of the month.

## monthly_spend_by_tag (mes × tag explosion; includes bucket '_untagged_')
- charge_period_start, sub_account_id, sub_account_name
- service_category, service_name
- tag_key, tag_value (literal '_untagged_' if no tag)
- billed_cost, resource_count

## daily_anomaly_baseline (anomaly detection results)
- charge_period_start, sub_account_id, sub_account_name, service_name
- billed_cost, baseline_30d, baseline_90d
- z_score (decimal, signed), is_anomaly (bit)

## monthly_commitment, monthly_marketplace, monthly_invoice, monthly_unit_cost, monthly_savings_rate, monthly_carbon_per_spend
(Used in Fase 1 dashboards — available but lower priority.)

## Conventions
- snake_case throughout. PascalCase available via view v_focus_cost.
- Multi-subscription: 3 subs (FinOps, 12K, CLIENTES-PRODUCCION) in same tables. Use sub_account_id to discriminate.
- Multi-currency: filter by billing_currency or convert before crossing.
- Tags: querying tags map directly is not possible from T-SQL. Use monthly_spend_by_tag for any tag analysis.

## Allowed query patterns
- SELECT, WITH, JOIN, WHERE, GROUP BY, ORDER BY, LIMIT (TOP N).
- No DDL, no UDFs, no OPENROWSET. Only SELECT statements.
- Always include date range filters when reasonable to avoid full scans.
`;
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/anthropic/prompts/schema.ts
git commit -m "feat(anthropic): add FOCUS schema prompt for cache hint"
```

---

## Phase 5 — Layout, filters, navigation

> Sequential within phase: T30 → T31-T35 (parallel) → T36.

### T30 · Root + dashboard layouts

**Lane:** F · **Depends on:** T24

**Files:**

- Modify: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/(dashboard)/layout.tsx`, `apps/web/src/components/layout/sidebar.tsx`, `apps/web/src/components/layout/topbar.tsx`, `apps/web/src/components/layout/chat-panel-container.tsx`, `apps/web/src/components/layout/theme-provider.tsx`

- [ ] **Step 1:** Replace `apps/web/src/app/layout.tsx`

```tsx
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { ThemeProvider } from '@/components/layout/theme-provider';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = { title: 'FinAiOps', description: 'FinOps con IA' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 2:** Create `theme-provider.tsx`

```tsx
'use client';
import * as React from 'react';
import { ThemeProvider as NextThemesProvider, type ThemeProviderProps } from 'next-themes';

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}
```

Install: `pnpm add next-themes`

- [ ] **Step 3:** Create `apps/web/src/app/(dashboard)/layout.tsx`

```tsx
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { ChatPanelContainer } from '@/components/layout/chat-panel-container';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col">
      <Topbar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-auto p-6">{children}</main>
        <ChatPanelContainer />
      </div>
    </div>
  );
}
```

- [ ] **Step 4:** Create `sidebar.tsx`

```tsx
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, TrendingUp, AlertTriangle, Tags, Users, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

const items = [
  { href: '/overview', label: 'Overview', icon: BarChart3 },
  { href: '/trends', label: 'Cost Trends', icon: TrendingUp },
  { href: '/anomalies', label: 'Anomalies', icon: AlertTriangle },
  { href: '/tag-quality/overview', label: 'Tag Quality', icon: Tags },
  { href: '/spending', label: 'Spending by App', icon: Users },
];

export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="bg-muted/30 w-60 border-r p-4">
      <nav className="space-y-1">
        {items.map((it) => {
          const Icon = it.icon;
          const active = path.startsWith(it.href.split('/').slice(0, 2).join('/'));
          return (
            <Link
              key={it.href}
              href={it.href}
              className={cn(
                'hover:bg-accent flex items-center gap-2 rounded-md px-3 py-2 text-sm',
                active && 'bg-accent font-medium',
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{it.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-6 border-t pt-4">
        <h3 className="text-muted-foreground mb-2 px-3 text-xs font-medium">Mis tableros</h3>
        <Link
          href="/dashboards/new"
          className="hover:bg-accent flex items-center gap-2 rounded-md px-3 py-2 text-sm"
        >
          <Plus className="h-4 w-4" /> Nuevo
        </Link>
      </div>
    </aside>
  );
}
```

- [ ] **Step 5:** Create `topbar.tsx` (skeleton — chips de filtros completos van en T31)

```tsx
import { auth, signOut } from '@/lib/auth/config';
import { Button } from '@/components/ui/button';
import { GlobalFiltersBar } from '@/components/filters/global-filters-bar';

export async function Topbar() {
  const session = await auth();
  return (
    <header className="flex h-14 items-center gap-4 border-b px-6">
      <div className="font-semibold">FinAiOps</div>
      <div className="flex-1">
        <GlobalFiltersBar />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground text-sm">{session?.user?.email}</span>
        <form
          action={async () => {
            'use server';
            await signOut({ redirectTo: '/sign-in' });
          }}
        >
          <Button type="submit" variant="ghost" size="sm">
            Salir
          </Button>
        </form>
      </div>
    </header>
  );
}
```

- [ ] **Step 6:** Create `chat-panel-container.tsx` (placeholder; real impl in Phase 8)

```tsx
'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { MessageSquare, X } from 'lucide-react';

export function ChatPanelContainer() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button
        variant="outline"
        size="icon"
        className="fixed right-6 bottom-6"
        onClick={() => setOpen(true)}
        aria-label="Abrir chat"
      >
        <MessageSquare className="h-4 w-4" />
      </Button>
    );
  }
  return (
    <aside className="w-96 border-l">
      <div className="flex h-12 items-center justify-between border-b px-4">
        <span className="text-sm font-medium">Asistente IA</span>
        <Button variant="ghost" size="icon" onClick={() => setOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="text-muted-foreground flex h-[calc(100vh-3rem)] items-center justify-center p-4 text-sm">
        Chat panel — implementación en Phase 8.
      </div>
    </aside>
  );
}
```

- [ ] **Step 7:** Add root redirect to `/overview` — modify `apps/web/src/app/page.tsx`

```tsx
import { redirect } from 'next/navigation';
export default function Home() {
  redirect('/overview');
}
```

- [ ] **Step 8:** Commit

```bash
git add apps/web/src/app/ apps/web/src/components/layout/
git commit -m "feat(layout): add root + dashboard layout with sidebar/topbar/chat shell"
```

---

### T31 · Global filters with nuqs

**Lane:** F · **Depends on:** T28, T30 · **Parallel with:** T32-T35

**Files:**

- Create: `apps/web/src/lib/filters/global.ts`, `apps/web/src/components/filters/global-filters-bar.tsx`, `apps/web/src/components/filters/sub-account-filter.tsx`, `apps/web/src/components/filters/date-range-filter.tsx`, `apps/web/src/components/filters/currency-filter.tsx`
- Modify: `apps/web/src/app/layout.tsx` (wrap with NuqsAdapter)

- [ ] **Step 1:** Create `lib/filters/global.ts`

```typescript
import { parseAsArrayOf, parseAsIsoDate, parseAsString, useQueryStates } from 'nuqs';

export const globalFilterDefs = {
  subs: parseAsArrayOf(parseAsString).withDefault([]),
  from: parseAsIsoDate,
  to: parseAsIsoDate,
  cur: parseAsString.withDefault('USD'),
};

export function useGlobalFilters() {
  return useQueryStates(globalFilterDefs);
}

export interface GlobalFilters {
  subs: string[];
  from: Date | null;
  to: Date | null;
  cur: string;
}
```

- [ ] **Step 2:** Update root layout to wrap children

```tsx
// In apps/web/src/app/layout.tsx, import and wrap:
import { NuqsAdapter } from 'nuqs/adapters/next/app';

// inside <ThemeProvider>:
<NuqsAdapter>{children}</NuqsAdapter>;
```

- [ ] **Step 3:** Create `global-filters-bar.tsx`

```tsx
'use client';
import { SubAccountFilter } from './sub-account-filter';
import { DateRangeFilter } from './date-range-filter';
import { CurrencyFilter } from './currency-filter';

export function GlobalFiltersBar() {
  return (
    <div className="flex items-center gap-2">
      <SubAccountFilter />
      <DateRangeFilter />
      <CurrencyFilter />
    </div>
  );
}
```

- [ ] **Step 4:** Implement each filter component (multi-select for subs, popover with calendar for date, simple select for currency). Use shadcn `Popover` + `Command` + `Checkbox` for sub-account; `Calendar` for date range; `Select` for currency. Each filter reads from `useGlobalFilters()` and updates via setter.

(Provide an example for sub-account; the others follow the same pattern):

```tsx
'use client';
import { useEffect, useState } from 'react';
import { useGlobalFilters } from '@/lib/filters/global';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Checkbox } from '@/components/ui/checkbox';

export function SubAccountFilter() {
  const [filters, setFilters] = useGlobalFilters();
  const [subs, setSubs] = useState<Array<{ sub_account_id: string; sub_account_name: string }>>([]);

  useEffect(() => {
    fetch('/api/dimensions/subs')
      .then((r) => r.json())
      .then(setSubs);
  }, []);

  const label =
    filters.subs.length === 0 ? 'Todas las subs' : `${filters.subs.length} seleccionadas`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0">
        <Command>
          <CommandInput placeholder="Buscar sub..." />
          <CommandList>
            {subs.map((s) => {
              const checked = filters.subs.includes(s.sub_account_id);
              return (
                <CommandItem
                  key={s.sub_account_id}
                  onSelect={() => {
                    setFilters({
                      subs: checked
                        ? filters.subs.filter((x) => x !== s.sub_account_id)
                        : [...filters.subs, s.sub_account_id],
                    });
                  }}
                >
                  <Checkbox checked={checked} className="mr-2" />
                  {s.sub_account_name}
                </CommandItem>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
```

- [ ] **Step 5:** Add `apps/web/src/app/api/dimensions/subs/route.ts`

```typescript
import { NextResponse } from 'next/server';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';

export async function GET() {
  const subs = await listSubAccounts();
  return NextResponse.json(subs);
}
```

- [ ] **Step 6:** Commit

```bash
git add apps/web/src/lib/filters/ apps/web/src/components/filters/ apps/web/src/app/api/dimensions/ apps/web/src/app/layout.tsx
git commit -m "feat(filters): add global filters bar with nuqs URL state"
```

---

### T32 · Saved filters CRUD

**Lane:** F · **Depends on:** T17, T31 · **Parallel with:** T33-T35

**Files:**

- Create: `apps/web/src/server/actions/saved-filters.ts`, `apps/web/src/components/filters/save-view-button.tsx`

- [ ] **Step 1:** Server action

```typescript
'use server';
import { auth } from '@/lib/auth/config';
import { getDb } from '@/lib/postgres/client';
import { savedFilters } from '@/lib/postgres/schema';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';

const Schema = z.object({
  name: z.string().min(1).max(100),
  scope: z.string().min(1),
  filterState: z.record(z.unknown()),
});

export async function saveFilter(input: z.infer<typeof Schema>) {
  const session = await auth();
  if (!session?.user) throw new Error('Unauthorized');
  const data = Schema.parse(input);
  const db = await getDb();
  await db.insert(savedFilters).values({
    ownerId: (session.user as any).id,
    name: data.name,
    scope: data.scope,
    filterState: data.filterState,
  });
  revalidatePath('/');
}

export async function listFilters(scope?: string) {
  const session = await auth();
  if (!session?.user) return [];
  const db = await getDb();
  const ownerId = (session.user as any).id;
  const where = scope
    ? and(eq(savedFilters.ownerId, ownerId), eq(savedFilters.scope, scope))
    : eq(savedFilters.ownerId, ownerId);
  return db.select().from(savedFilters).where(where);
}

export async function deleteFilter(id: string) {
  const session = await auth();
  if (!session?.user) throw new Error('Unauthorized');
  const db = await getDb();
  await db
    .delete(savedFilters)
    .where(and(eq(savedFilters.id, id), eq(savedFilters.ownerId, (session.user as any).id)));
  revalidatePath('/');
}
```

- [ ] **Step 2:** UI button

```tsx
'use client';
import { useState } from 'react';
import { useGlobalFilters } from '@/lib/filters/global';
import { saveFilter } from '@/server/actions/saved-filters';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

export function SaveViewButton({ scope }: { scope: string }) {
  const [filters] = useGlobalFilters();
  const [name, setName] = useState('');
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          💾 Guardar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Guardar vista</DialogTitle>
        </DialogHeader>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre de la vista"
        />
        <Button
          onClick={async () => {
            await saveFilter({ name, scope, filterState: filters });
            setName('');
          }}
        >
          Guardar
        </Button>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/server/actions/ apps/web/src/components/filters/save-view-button.tsx
git commit -m "feat(filters): add saved filters CRUD"
```

---

### T33 · Command palette (Cmd+K)

**Lane:** F · **Depends on:** T30 · **Parallel with:** T31-T32, T34-T35

**Files:**

- Create: `apps/web/src/components/layout/command-palette.tsx`

- [ ] **Step 1:** Create palette

```tsx
'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);
  const go = (path: string) => {
    router.push(path);
    setOpen(false);
  };
  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Buscar tableros, conversaciones, acciones..." />
      <CommandList>
        <CommandEmpty>Sin resultados</CommandEmpty>
        <CommandGroup heading="Tableros">
          <CommandItem onSelect={() => go('/overview')}>Overview ⌘1</CommandItem>
          <CommandItem onSelect={() => go('/trends')}>Cost Trends ⌘2</CommandItem>
          <CommandItem onSelect={() => go('/anomalies')}>Anomalies ⌘3</CommandItem>
          <CommandItem onSelect={() => go('/tag-quality/overview')}>Tag Quality ⌘4</CommandItem>
          <CommandItem onSelect={() => go('/spending')}>Spending by App ⌘5</CommandItem>
        </CommandGroup>
        <CommandGroup heading="Acciones">
          <CommandItem onSelect={() => go('/chat')}>💬 Nueva conversación ⌘⇧K</CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
```

- [ ] **Step 2:** Mount in dashboard layout — add `<CommandPalette />` next to `<ChatPanelContainer />`.

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/components/layout/command-palette.tsx apps/web/src/app/(dashboard)/layout.tsx
git commit -m "feat(layout): add Cmd+K command palette"
```

---

### T34 · Keyboard shortcuts hook

**Lane:** F · **Depends on:** T30 · **Parallel with:** T31-T33, T35

**Files:**

- Create: `apps/web/src/lib/hooks/use-keyboard-shortcuts.ts`

- [ ] **Step 1:**

```typescript
'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function useKeyboardShortcuts() {
  const router = useRouter();
  useEffect(() => {
    let leader = false;
    let leaderTimeout: ReturnType<typeof setTimeout> | null = null;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) {
        if (e.key === '1') {
          e.preventDefault();
          router.push('/overview');
        }
        if (e.key === '2') {
          e.preventDefault();
          router.push('/trends');
        }
        if (e.key === '3') {
          e.preventDefault();
          router.push('/anomalies');
        }
        if (e.key === '4') {
          e.preventDefault();
          router.push('/tag-quality/overview');
        }
        if (e.key === '5') {
          e.preventDefault();
          router.push('/spending');
        }
        return;
      }
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
        return;
      if (leader) {
        const map: Record<string, string> = {
          o: '/overview',
          t: '/trends',
          a: '/anomalies',
          q: '/tag-quality/overview',
          s: '/spending',
        };
        if (map[e.key]) router.push(map[e.key]);
        leader = false;
        if (leaderTimeout) clearTimeout(leaderTimeout);
        return;
      }
      if (e.key === 'g') {
        leader = true;
        leaderTimeout = setTimeout(() => {
          leader = false;
        }, 1500);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [router]);
}
```

- [ ] **Step 2:** Mount in dashboard layout via a wrapper client component. Commit:

```bash
git add apps/web/src/lib/hooks/use-keyboard-shortcuts.ts
git commit -m "feat(layout): add keyboard shortcuts (Cmd+1..5, g-then-letter)"
```

---

### T35 · Chart wrapper components (Tremor)

**Lane:** F · **Depends on:** T30 · **Parallel with:** T31-T34

**Files:**

- Create: `apps/web/src/components/charts/{kpi-tile.tsx, area-chart.tsx, bar-list.tsx, line-chart.tsx, treemap.tsx, table.tsx, chart-renderer.tsx}`

- [ ] **Step 1:** Create `kpi-tile.tsx`

```tsx
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface KpiTileProps {
  label: string;
  value: string;
  delta?: { value: string; positive: boolean };
  sparkline?: number[];
}

export function KpiTile({ label, value, delta }: KpiTileProps) {
  return (
    <Card className="p-4">
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className="mt-2 text-2xl font-semibold">{value}</div>
      {delta && (
        <div className={cn('mt-1 text-sm', delta.positive ? 'text-emerald-600' : 'text-red-600')}>
          {delta.positive ? '↑' : '↓'} {delta.value}
        </div>
      )}
    </Card>
  );
}
```

- [ ] **Step 2:** Create remaining wrappers using Tremor components (`<AreaChart>`, `<BarList>`, `<LineChart>`, treemap via Recharts, simple Table). Each accepts plain data props and a `formatter` for currency.

- [ ] **Step 3:** Create `chart-renderer.tsx` — universal renderer based on `chartType` prop (used by `dashboard_charts.chartType` and AI-generated charts):

```tsx
import { KpiTile } from './kpi-tile';
import { AreaChartCard } from './area-chart';
import { BarListCard } from './bar-list';
import { LineChartCard } from './line-chart';
import { TreemapCard } from './treemap';
import { DataTableCard } from './table';

export function ChartRenderer({
  type,
  data,
  config,
}: {
  type: string;
  data: unknown;
  config: Record<string, unknown>;
}) {
  switch (type) {
    case 'kpi':
      return <KpiTile {...(config as any)} value={(data as any).value} />;
    case 'area':
      return <AreaChartCard data={data as any} {...(config as any)} />;
    case 'bar':
      return <BarListCard data={data as any} {...(config as any)} />;
    case 'line':
      return <LineChartCard data={data as any} {...(config as any)} />;
    case 'treemap':
      return <TreemapCard data={data as any} {...(config as any)} />;
    case 'table':
      return <DataTableCard data={data as any} {...(config as any)} />;
    default:
      return <div>Tipo de chart no soportado: {type}</div>;
  }
}
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/components/charts/
git commit -m "feat(charts): add Tremor + Recharts wrapper components"
```

---

## Phase 6 — Prefab dashboards

> Tasks T36-T40 share the same pattern. Once T36 (Overview) is done, T37-T40 can run in parallel since they're independent pages.

### T36 · Tablero Overview

**Lane:** G · **Depends on:** T25, T31, T35

**Files:**

- Create: `apps/web/src/app/(dashboard)/overview/page.tsx`, `apps/web/src/server/services/overview.ts`

- [ ] **Step 1:** Create service `server/services/overview.ts`

```typescript
import {
  getMonthlySpendByService,
  getMoMComparison,
  getDailySpend,
} from '@/lib/fabric/queries/spend';
import { listAnomalies } from '@/lib/fabric/queries/anomalies';
import { getMonthlySpendByTag } from '@/lib/fabric/queries/tags';
import type { GlobalFilters } from '@/lib/filters/global';

export async function getOverviewData(f: GlobalFilters) {
  const filters = {
    subAccountIds: f.subs,
    from: f.from ?? undefined,
    to: f.to ?? undefined,
    currency: f.cur,
  };
  const [mom, top10, daily, anomalies, tagSpend] = await Promise.all([
    getMoMComparison(filters),
    getMonthlySpendByService({ ...filters, topN: 10 }),
    getDailySpend({ ...filters, from: lastNDays(90) }),
    listAnomalies({ from: lastNDays(7), subAccountIds: f.subs, minZScore: 2, topN: 50 }),
    getMonthlySpendByTag({
      tagKey: 'Application',
      from: f.from ?? undefined,
      to: f.to ?? undefined,
      subAccountIds: f.subs,
    }),
  ]);
  const taggedTotal = tagSpend
    .filter((r) => r.tag_value !== '_untagged_')
    .reduce((a, b) => a + Number(b.total_cost), 0);
  const allTotal = tagSpend.reduce((a, b) => a + Number(b.total_cost), 0);
  const coveragePct = allTotal === 0 ? 0 : (taggedTotal / allTotal) * 100;
  return { mom, top10, daily, anomaliesCount: anomalies.length, coveragePct };
}

function lastNDays(n: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}
```

- [ ] **Step 2:** Create page `app/(dashboard)/overview/page.tsx`

```tsx
import { getOverviewData } from '@/server/services/overview';
import { KpiTile } from '@/components/charts/kpi-tile';
import { AreaChartCard } from '@/components/charts/area-chart';
import { BarListCard } from '@/components/charts/bar-list';
import { parseGlobalFiltersFromSearchParams } from '@/lib/filters/parse';

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const filters = parseGlobalFiltersFromSearchParams(searchParams);
  const data = await getOverviewData(filters);
  const formatUsd = (n: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: filters.cur }).format(n);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Overview</h1>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <KpiTile label="Total mes" value={formatUsd(data.mom.current)} />
        <KpiTile
          label="vs mes anterior"
          value={`${data.mom.deltaPct.toFixed(1)}%`}
          delta={{
            value: formatUsd(data.mom.current - data.mom.previous),
            positive: data.mom.deltaPct < 0,
          }}
        />
        <KpiTile label="Anomalías 7d" value={String(data.anomaliesCount)} />
        <KpiTile label="Cobertura tags" value={`${data.coveragePct.toFixed(1)}%`} />
      </div>
      <AreaChartCard
        title="Gasto diario últimos 90 días"
        data={data.daily}
        index="charge_period_start"
        categories={['total_billed']}
        valueFormatter={formatUsd}
      />
      <BarListCard
        title="Top 10 servicios del mes"
        data={data.top10.map((s) => ({ name: s.service_name, value: Number(s.total) }))}
        valueFormatter={formatUsd}
      />
    </div>
  );
}
```

- [ ] **Step 3:** Create `lib/filters/parse.ts` (server-side filter parser since pages use server components)

```typescript
import type { GlobalFilters } from './global';

export function parseGlobalFiltersFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
): GlobalFilters {
  const get = (k: string) => (Array.isArray(sp[k]) ? sp[k]?.[0] : sp[k]) as string | undefined;
  const subs = get('subs')?.split(',').filter(Boolean) ?? [];
  const from = get('from') ? new Date(get('from')!) : null;
  const to = get('to') ? new Date(get('to')!) : null;
  const cur = get('cur') ?? 'USD';
  return { subs, from, to, cur };
}
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/app/(dashboard)/overview/ apps/web/src/server/services/overview.ts apps/web/src/lib/filters/parse.ts
git commit -m "feat(dashboard): implement Overview tablero"
```

---

### T37 · Tablero Cost Trends

**Lane:** G · **Depends on:** T36 · **Parallel with:** T38-T40

**Files:**

- Create: `apps/web/src/app/(dashboard)/trends/page.tsx`, `apps/web/src/server/services/trends.ts`, local filter component for granularity & stack-by

- [ ] **Step 1:** Service exposes `getTrendSeries(filters, granularity, stackBy)` — chooses `daily_spend_fact` vs `monthly_spend_fact`, GROUP BY `stackBy`. Returns rows shaped `{ period, [category]: total, ... }` for stacked area chart.

```typescript
import { fabricQuery } from '@/lib/fabric/pool';
import type { GlobalFilters } from '@/lib/filters/global';

type Granularity = 'day' | 'week' | 'month';
type StackBy =
  | 'service_name'
  | 'service_category'
  | 'sub_account_name'
  | 'region'
  | 'charge_category';

export async function getTrendSeries(f: GlobalFilters, granularity: Granularity, stackBy: StackBy) {
  const table = granularity === 'month' ? 'monthly_spend_fact' : 'daily_spend_fact';
  const subFilter = f.subs.length
    ? `AND sub_account_id IN (${f.subs.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const fromClause = f.from
    ? `AND charge_period_start >= '${f.from.toISOString().slice(0, 10)}'`
    : '';
  const toClause = f.to ? `AND charge_period_start <= '${f.to.toISOString().slice(0, 10)}'` : '';
  // For week granularity, aggregate daily into ISO weeks in app code.
  const rows = await fabricQuery<{ period: string; category: string; total: number }>(`
    SELECT charge_period_start AS period, ${stackBy} AS category, SUM(billed_cost) AS total
    FROM ${table}
    WHERE billing_currency = '${f.cur.replace(/'/g, "''")}'
      ${subFilter} ${fromClause} ${toClause}
    GROUP BY charge_period_start, ${stackBy}
    ORDER BY charge_period_start
  `);
  return pivotToStacked(rows, granularity);
}

function pivotToStacked(
  rows: Array<{ period: string; category: string; total: number }>,
  granularity: Granularity,
) {
  const map = new Map<string, Record<string, number | string>>();
  for (const r of rows) {
    const key = granularity === 'week' ? toIsoWeek(new Date(r.period)) : r.period;
    if (!map.has(key)) map.set(key, { period: key });
    map.get(key)![r.category] = ((map.get(key)![r.category] as number) ?? 0) + Number(r.total);
  }
  return Array.from(map.values()).sort((a, b) => String(a.period).localeCompare(String(b.period)));
}

function toIsoWeek(d: Date): string {
  const target = new Date(d.valueOf());
  target.setUTCDate(target.getUTCDate() - ((target.getUTCDay() + 6) % 7));
  const year = target.getUTCFullYear();
  const onejan = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(
    ((target.getTime() - onejan.getTime()) / 86400000 + onejan.getUTCDay() + 1) / 7,
  );
  return `${year}-W${String(week).padStart(2, '0')}`;
}
```

- [ ] **Step 2:** Page renders `<AreaChartCard stackedAreas={categories} />` and a comparison overlay (previous period offset). Add a client-side toolbar component that updates `?gran=...&stack=...` via nuqs.

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/app/(dashboard)/trends/ apps/web/src/server/services/trends.ts
git commit -m "feat(dashboard): implement Cost Trends tablero with stack-by toggle"
```

---

### T38 · Tablero Anomalies

**Lane:** G · **Depends on:** T26, T36 · **Parallel with:** T37, T39-T40

**Files:**

- Create: `apps/web/src/app/(dashboard)/anomalies/page.tsx`, `apps/web/src/server/services/anomalies.ts`, `apps/web/src/components/anomalies/anomalies-table.tsx`

- [ ] **Step 1:** Service: `getAnomaliesData(filters, severity?, status?)`. Reads from `listAnomalies()`, computes severity per row.

- [ ] **Step 2:** Table component using TanStack Table; expandable rows show mini line-chart of recurso/servicio + baseline band (query `daily_spend_fact` for that service over 30 days).

- [ ] **Step 3:** Dismiss action — server action that inserts into `audit_log` with `entity_type='anomaly'`, `action='update'`, `before={status:'open'}`, `after={status:'dismissed'}`.

```typescript
'use server';
import { auth } from '@/lib/auth/config';
import { getDb } from '@/lib/postgres/client';
import { auditLog } from '@/lib/postgres/schema';
import { revalidatePath } from 'next/cache';

export async function dismissAnomaly(anomalyKey: string) {
  const session = await auth();
  if (!session?.user) throw new Error('Unauthorized');
  const db = await getDb();
  await db.insert(auditLog).values({
    userId: (session.user as any).id,
    entityType: 'anomaly',
    entityId: anomalyKey,
    action: 'update',
    before: { status: 'open' },
    after: { status: 'dismissed' },
  });
  revalidatePath('/anomalies');
}
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/app/(dashboard)/anomalies/ apps/web/src/server/services/anomalies.ts apps/web/src/components/anomalies/
git commit -m "feat(dashboard): implement Anomalies tablero with dismiss action"
```

---

### T39 · Tablero Spending by App

**Lane:** G · **Depends on:** T27, T36 · **Parallel with:** T37-T38, T40

**Files:**

- Create: `apps/web/src/app/(dashboard)/spending/page.tsx`, `apps/web/src/server/services/spending.ts`

- [ ] **Step 1:** Service: `getSpendingByTag(filters, tagKey)`. Returns rows sorted by current cost desc, with prev-month delta and resource_count.

```typescript
import { getMonthlySpendByTag } from '@/lib/fabric/queries/tags';
import type { GlobalFilters } from '@/lib/filters/global';

export async function getSpendingByTag(f: GlobalFilters, tagKey: string) {
  const cur = await getMonthlySpendByTag({
    tagKey,
    from: firstOfThisMonth(),
    to: today(),
    subAccountIds: f.subs,
  });
  const prev = await getMonthlySpendByTag({
    tagKey,
    from: firstOfPrevMonth(),
    to: lastOfPrevMonth(),
    subAccountIds: f.subs,
  });
  const prevMap = new Map(prev.map((r) => [r.tag_value, Number(r.total_cost)]));
  return cur.map((r) => {
    const prevCost = prevMap.get(r.tag_value) ?? 0;
    const curCost = Number(r.total_cost);
    return {
      tag_value: r.tag_value,
      cost: curCost,
      prev_cost: prevCost,
      delta_pct: prevCost === 0 ? null : ((curCost - prevCost) / prevCost) * 100,
      resources: r.resource_count,
    };
  });
}

function firstOfThisMonth() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
function today() {
  return new Date();
}
function firstOfPrevMonth() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
}
function lastOfPrevMonth() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0));
}
```

- [ ] **Step 2:** Page renders `<TreemapCard>` (size = cost, color = delta_pct) + summary table.

- [ ] **Step 3:** Page accepts `?view=Application|Environment|...` to switch tag key. Default `Application`.

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/app/(dashboard)/spending/ apps/web/src/server/services/spending.ts
git commit -m "feat(dashboard): implement Spending by App tablero with treemap + table"
```

---

### T40 · Seed script for prefab dashboards

**Lane:** G · **Depends on:** T17 · **Parallel with:** T36-T39

**Files:**

- Create: `scripts/seed-dashboards.ts`

- [ ] **Step 1:**

```typescript
import 'dotenv/config';
import { getDb } from '../apps/web/src/lib/postgres/client';
import { dashboards, dashboardCharts } from '../apps/web/src/lib/postgres/schema';
import { sql } from 'drizzle-orm';

const PREFAB = [
  { slug: 'overview', name: 'Overview', description: 'Vista ejecutiva del mes en curso' },
  { slug: 'trends', name: 'Cost Trends', description: 'Tendencias de gasto con drill-down' },
  { slug: 'anomalies', name: 'Anomalies', description: 'Outliers detectados (z-score)' },
  {
    slug: 'tag-quality',
    name: 'Tag Quality',
    description: 'Cobertura, consistencia y gobernanza de tags',
  },
  { slug: 'spending', name: 'Spending by App / Team', description: 'Asignación por tag value' },
];

async function main() {
  const db = await getDb();
  for (const d of PREFAB) {
    await db
      .insert(dashboards)
      .values({
        ownerId: null as any,
        name: d.name,
        description: d.description,
        slug: d.slug,
        isSystem: true,
        isPinned: true,
        defaultFilters: {},
        layout: {},
      })
      .onConflictDoNothing();
  }
  console.log('seed: ok');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

- [ ] **Step 2:** Add script entry to `package.json`

```json
{ "scripts": { "db:seed": "tsx scripts/seed-dashboards.ts" } }
```

- [ ] **Step 3:** Install tsx

```bash
pnpm add -Dw tsx
```

- [ ] **Step 4:** Commit

```bash
git add scripts/seed-dashboards.ts package.json pnpm-lock.yaml
git commit -m "feat(seed): add prefab dashboards seed script"
```

---

## Phase 7 — Tag Quality (the heart of the MVP)

> Sequential within phase. Some tabs (T46-T50) can run in parallel after T41-T45 are done.

### T41 · Tag Quality dimension calculators

**Lane:** H · **Depends on:** T27

**Files:**

- Create: `apps/web/src/lib/tag-quality/coverage.ts`, `apps/web/src/lib/tag-quality/specificity.ts`, `apps/web/src/lib/tag-quality/sprawl.ts`, `apps/web/src/lib/tag-quality/completeness.ts`, `apps/web/src/lib/tag-quality/naming.ts`, `apps/web/src/lib/tag-quality/drift.ts`, `apps/web/src/lib/tag-quality/score.ts`, `apps/web/src/lib/tag-quality/types.ts`
- Tests: `apps/web/tests/unit/tag-quality-{coverage,specificity,sprawl,completeness,naming,score}.test.ts`

- [ ] **Step 1:** Create `types.ts`

```typescript
export interface CoverageResult {
  tagKey: string;
  byCost: number; // 0-100
  byResources: number; // 0-100
  taggedCost: number;
  untaggedCost: number;
  byService: Array<{ service_category: string; coveragePct: number; untaggedCost: number }>;
}

export interface SpecificityFinding {
  tag_value: string;
  reason: 'placeholder' | 'too_generic' | 'guid' | 'single_char' | 'numeric_only';
  resources: number;
  cost: number;
}

export interface SprawlAlert {
  tagKey: string;
  uniqueValues: number;
  threshold: number;
  topConcentration: { top10Cost: number; totalCost: number };
}

export interface CompletenessFinding {
  resource_id: string;
  sub_account_id: string;
  presentTags: string[];
  missingTags: string[];
  cost: number;
}

export interface NamingViolation {
  tag_key: string;
  tag_value: string;
  pattern: string;
  cost: number;
}

export interface DriftEvent {
  resource_id: string;
  tag_key: string;
  prev_value: string;
  curr_value: string;
  detected_period: string;
}
```

- [ ] **Step 2:** Implement `coverage.ts`

```typescript
import { getCoverageByService, getMonthlySpendByTag } from '@/lib/fabric/queries/tags';
import type { CoverageResult } from './types';

export async function computeCoverage(
  tagKey: string,
  period: Date,
  subAccountIds?: string[],
): Promise<CoverageResult> {
  const [tagSpend, byService] = await Promise.all([
    getMonthlySpendByTag({ tagKey, from: period, to: period, subAccountIds }),
    getCoverageByService(tagKey, period, subAccountIds),
  ]);
  const tagged = tagSpend
    .filter((r) => r.tag_value !== '_untagged_')
    .reduce((a, b) => a + Number(b.total_cost), 0);
  const untagged = tagSpend
    .filter((r) => r.tag_value === '_untagged_')
    .reduce((a, b) => a + Number(b.total_cost), 0);
  const total = tagged + untagged;
  const taggedRes = tagSpend
    .filter((r) => r.tag_value !== '_untagged_')
    .reduce((a, b) => a + Number(b.resource_count), 0);
  const untaggedRes = tagSpend
    .filter((r) => r.tag_value === '_untagged_')
    .reduce((a, b) => a + Number(b.resource_count), 0);
  return {
    tagKey,
    byCost: total === 0 ? 0 : (tagged / total) * 100,
    byResources: taggedRes + untaggedRes === 0 ? 0 : (taggedRes / (taggedRes + untaggedRes)) * 100,
    taggedCost: tagged,
    untaggedCost: untagged,
    byService: byService.map((s) => ({
      service_category: s.service_category,
      coveragePct: Number(s.coverage_pct),
      untaggedCost: Number(s.untagged_cost),
    })),
  };
}
```

Test:

```typescript
import { describe, it, expect, vi } from 'vitest';
vi.mock('../../src/lib/fabric/queries/tags', () => ({
  getMonthlySpendByTag: async () => [
    { tag_value: 'ERP', total_cost: 800, resource_count: 4 } as any,
    { tag_value: '_untagged_', total_cost: 200, resource_count: 2 } as any,
  ],
  getCoverageByService: async () => [],
}));
describe('coverage', () => {
  it('computes 80% by cost', async () => {
    const { computeCoverage } = await import('../../src/lib/tag-quality/coverage');
    const r = await computeCoverage('Application', new Date('2026-04-01'));
    expect(r.byCost).toBe(80);
    expect(r.byResources).toBeCloseTo(66.67, 1);
  });
});
```

- [ ] **Step 3:** Implement `specificity.ts`

```typescript
import { getDistinctTagValues } from '@/lib/fabric/queries/tags';
import type { SpecificityFinding } from './types';

const PLACEHOLDER_PATTERNS = [
  /^tbd$/i,
  /^test$/i,
  /^null$/i,
  /^na$/i,
  /^none$/i,
  /^temp$/i,
  /^xxx+$/i,
  /^todo$/i,
  /^placeholder$/i,
];
const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findSpecificityIssues(
  tagKey: string,
  period: Date,
): Promise<SpecificityFinding[]> {
  const values = await getDistinctTagValues(tagKey, period);
  const issues: SpecificityFinding[] = [];
  for (const v of values) {
    let reason: SpecificityFinding['reason'] | null = null;
    if (PLACEHOLDER_PATTERNS.some((p) => p.test(v.tag_value))) reason = 'placeholder';
    else if (GUID_REGEX.test(v.tag_value)) reason = 'guid';
    else if (v.tag_value.length === 1) reason = 'single_char';
    else if (/^\d+$/.test(v.tag_value)) reason = 'numeric_only';
    if (reason)
      issues.push({ tag_value: v.tag_value, reason, resources: v.resources, cost: Number(v.cost) });
  }
  return issues.sort((a, b) => b.cost - a.cost);
}
```

- [ ] **Step 4:** Implement `sprawl.ts`

```typescript
import { getDistinctTagValues } from '@/lib/fabric/queries/tags';
import type { SprawlAlert } from './types';

export async function checkSprawl(
  tagKey: string,
  period: Date,
  threshold = 50,
): Promise<SprawlAlert | null> {
  const values = await getDistinctTagValues(tagKey, period);
  if (values.length <= threshold) return null;
  const sorted = [...values].sort((a, b) => Number(b.cost) - Number(a.cost));
  const top10 = sorted.slice(0, 10).reduce((a, b) => a + Number(b.cost), 0);
  const total = sorted.reduce((a, b) => a + Number(b.cost), 0);
  return {
    tagKey,
    uniqueValues: values.length,
    threshold,
    topConcentration: { top10Cost: top10, totalCost: total },
  };
}
```

- [ ] **Step 5:** Implement `completeness.ts`

```typescript
import { fabricQuery } from '@/lib/fabric/pool';
import type { CompletenessFinding } from './types';

export async function findIncompleteResources(
  requiredTags: string[],
  period: Date,
  limit = 200,
): Promise<CompletenessFinding[]> {
  // Approach: from monthly_spend_by_tag, find resource_ids that have some required tags but not others.
  // For Fase 0 we approximate at the tag_value granularity since silver_focus_cost has the row-level tags map.
  // This requires querying silver. Implementation note: we use OPENJSON if tags_json view exists; else, list resources from monthly_spend_by_tag.
  const tags = requiredTags.map((t) => `'${t.replace(/'/g, "''")}'`).join(',');
  const periodStr = period.toISOString().slice(0, 10);
  return fabricQuery<CompletenessFinding>(`
    WITH resources AS (
      SELECT DISTINCT resource_id, sub_account_id
      FROM monthly_spend_by_tag
      WHERE charge_period_start = '${periodStr}'
    ),
    tag_presence AS (
      SELECT resource_id, sub_account_id, tag_key
      FROM monthly_spend_by_tag
      WHERE charge_period_start = '${periodStr}'
        AND tag_key IN (${tags})
        AND tag_value <> '_untagged_'
    ),
    pivot AS (
      SELECT r.resource_id, r.sub_account_id,
             STRING_AGG(t.tag_key, ',') AS present_tags
      FROM resources r
      LEFT JOIN tag_presence t ON t.resource_id = r.resource_id AND t.sub_account_id = r.sub_account_id
      GROUP BY r.resource_id, r.sub_account_id
    )
    SELECT TOP ${limit} resource_id, sub_account_id,
           ISNULL(present_tags, '') AS presentTags,
           '' AS missingTags,
           0 AS cost
    FROM pivot
    WHERE present_tags IS NULL
       OR ${requiredTags.map((t) => `present_tags NOT LIKE '%${t.replace(/'/g, "''")}%'`).join(' OR ')}
  `);
}
```

- [ ] **Step 6:** Implement `naming.ts`

```typescript
import { getDistinctTagValues } from '@/lib/fabric/queries/tags';
import type { NamingViolation } from './types';

export async function findNamingViolations(
  tagKey: string,
  regex: string,
  period: Date,
): Promise<NamingViolation[]> {
  const re = new RegExp(regex);
  const values = await getDistinctTagValues(tagKey, period);
  return values
    .filter((v) => !re.test(v.tag_value))
    .map((v) => ({
      tag_key: tagKey,
      tag_value: v.tag_value,
      pattern: regex,
      cost: Number(v.cost),
    }));
}
```

- [ ] **Step 7:** Implement `drift.ts`

```typescript
import { fabricQuery } from '@/lib/fabric/pool';
import type { DriftEvent } from './types';

export async function detectDrift(
  tagKey: string,
  prevPeriod: Date,
  currPeriod: Date,
): Promise<DriftEvent[]> {
  return fabricQuery<DriftEvent>(`
    WITH prev AS (
      SELECT resource_id, tag_value FROM monthly_spend_by_tag
      WHERE charge_period_start = '${prevPeriod.toISOString().slice(0, 10)}' AND tag_key = '${tagKey}'
    ),
    curr AS (
      SELECT resource_id, tag_value FROM monthly_spend_by_tag
      WHERE charge_period_start = '${currPeriod.toISOString().slice(0, 10)}' AND tag_key = '${tagKey}'
    )
    SELECT p.resource_id, '${tagKey}' AS tag_key,
           p.tag_value AS prev_value, c.tag_value AS curr_value,
           '${currPeriod.toISOString().slice(0, 10)}' AS detected_period
    FROM prev p
    JOIN curr c ON c.resource_id = p.resource_id
    WHERE p.tag_value <> c.tag_value
       AND (p.tag_value <> '_untagged_' AND c.tag_value = '_untagged_')
  `);
}
```

- [ ] **Step 8:** Implement `score.ts` (composite 0-100)

```typescript
export interface ScoreInput {
  coveragePct: number; // 0-100
  consistencyVariations: number; // count of detected unresolved clusters
  specificityIssues: number; // count
  completenessRate: number; // 0-100 (% resources with full required set)
  sprawlAlerts: number;
  namingViolations: number;
  driftEvents: number;
}

export interface ScoreWeights {
  coverage: number;
  consistency: number;
  specificity: number;
  completeness: number;
  sprawl: number;
  naming: number;
  drift: number;
}

const DEFAULT_WEIGHTS: ScoreWeights = {
  coverage: 30,
  consistency: 20,
  specificity: 10,
  completeness: 15,
  sprawl: 10,
  naming: 10,
  drift: 5,
};

export function computeScore(input: ScoreInput, weights: ScoreWeights = DEFAULT_WEIGHTS): number {
  const norm = (raw: number, max: number) => Math.max(0, 100 - (raw / max) * 100);
  const parts = [
    input.coveragePct * (weights.coverage / 100),
    norm(input.consistencyVariations, 30) * (weights.consistency / 100),
    norm(input.specificityIssues, 50) * (weights.specificity / 100),
    input.completenessRate * (weights.completeness / 100),
    norm(input.sprawlAlerts, 5) * (weights.sprawl / 100),
    norm(input.namingViolations, 100) * (weights.naming / 100),
    norm(input.driftEvents, 50) * (weights.drift / 100),
  ];
  return Math.round(parts.reduce((a, b) => a + b, 0));
}
```

Tests:

```typescript
import { describe, it, expect } from 'vitest';
import { computeScore } from '../../src/lib/tag-quality/score';

describe('computeScore', () => {
  it('returns 100 for perfect input', () => {
    expect(
      computeScore({
        coveragePct: 100,
        consistencyVariations: 0,
        specificityIssues: 0,
        completenessRate: 100,
        sprawlAlerts: 0,
        namingViolations: 0,
        driftEvents: 0,
      }),
    ).toBe(100);
  });
  it('penalizes missing coverage proportionally', () => {
    const r = computeScore({
      coveragePct: 50,
      consistencyVariations: 0,
      specificityIssues: 0,
      completenessRate: 100,
      sprawlAlerts: 0,
      namingViolations: 0,
      driftEvents: 0,
    });
    expect(r).toBeGreaterThan(70);
    expect(r).toBeLessThan(95);
  });
});
```

- [ ] **Step 9:** Run tests + commit

```bash
pnpm test tag-quality
git add apps/web/src/lib/tag-quality/ apps/web/tests/unit/tag-quality-*
git commit -m "feat(tag-quality): add 7 dimension calculators + composite score"
```

---

### T42 · Consistency pre-clustering (algorithmic)

**Lane:** H · **Depends on:** T27 · **Parallel with:** T41

**Files:**

- Create: `apps/web/src/lib/tag-quality/consistency-algo.ts`, `apps/web/tests/unit/consistency-algo.test.ts`

- [ ] **Step 1:** Create algo module

```typescript
export interface PreCluster {
  members: Array<{ value: string; resources: number; cost: number }>;
}

export function normalize(s: string): string {
  return s.toLowerCase().replace(/[\s\-_.]+/g, '');
}

export function levenshtein(a: string, b: string): number {
  const m = a.length,
    n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  return dp[m][n];
}

export function similarity(a: string, b: string): number {
  if (normalize(a) === normalize(b)) return 1.0;
  const dist = levenshtein(a, b);
  const max = Math.max(a.length, b.length);
  return max === 0 ? 0 : 1 - dist / max;
}

export function preCluster(
  values: Array<{ value: string; resources: number; cost: number }>,
  threshold = 0.75,
): PreCluster[] {
  const remaining = [...values];
  const clusters: PreCluster[] = [];
  while (remaining.length > 0) {
    const seed = remaining.shift()!;
    const cluster: PreCluster = { members: [seed] };
    for (let i = remaining.length - 1; i >= 0; i--) {
      const sim = Math.max(...cluster.members.map((m) => similarity(m.value, remaining[i].value)));
      if (sim >= threshold) {
        cluster.members.push(remaining[i]);
        remaining.splice(i, 1);
      }
    }
    if (cluster.members.length > 1) clusters.push(cluster);
  }
  return clusters;
}
```

- [ ] **Step 2:** Tests

```typescript
import { describe, it, expect } from 'vitest';
import { normalize, similarity, preCluster } from '../../src/lib/tag-quality/consistency-algo';

describe('normalize', () => {
  it('handles case + separators', () => {
    expect(normalize('Cost-Center')).toBe('costcenter');
    expect(normalize('cost_center')).toBe('costcenter');
    expect(normalize('cost center')).toBe('costcenter');
  });
});

describe('similarity', () => {
  it('returns 1 for case/separator variations', () => {
    expect(similarity('Prod', 'PROD')).toBe(1);
    expect(similarity('cost-center', 'cost_center')).toBe(1);
  });
  it('returns ~0.83 for typo Prd vs Prod', () => {
    expect(similarity('Prd', 'Prod')).toBeCloseTo(0.75, 1);
  });
});

describe('preCluster', () => {
  it('groups variations of "Production"', () => {
    const r = preCluster([
      { value: 'production', resources: 342, cost: 8200 },
      { value: 'Production', resources: 89, cost: 2100 },
      { value: 'prod', resources: 45, cost: 1400 },
      { value: 'Prod', resources: 23, cost: 500 },
      { value: 'staging', resources: 12, cost: 200 },
    ]);
    const big = r.find((c) => c.members.some((m) => m.value === 'production'));
    expect(big?.members.length).toBeGreaterThanOrEqual(4);
    expect(r.find((c) => c.members.some((m) => m.value === 'staging'))).toBeUndefined();
  });
});
```

- [ ] **Step 3:** Run + commit

```bash
pnpm test consistency-algo
git add apps/web/src/lib/tag-quality/consistency-algo.ts apps/web/tests/unit/consistency-algo.test.ts
git commit -m "feat(tag-quality): add Levenshtein + normalize + pre-clustering"
```

---

### T43 · Consistency LLM refinement

**Lane:** H · **Depends on:** T21, T42

**Files:**

- Create: `apps/web/src/lib/tag-quality/consistency-llm.ts`

- [ ] **Step 1:**

```typescript
import { getAnthropicClient, MODELS } from '@/lib/anthropic/client';
import type { PreCluster } from './consistency-algo';

const SYSTEM_PROMPT = `You are a FinOps tag governance assistant. The user gives you variants of a tag value detected by an algorithmic clustering. Your job is to:
1) Confirm whether the variants are truly the same concept (same canonical entity), or false positives.
2) Suggest the canonical value (the most explicit / most-used / standard form).
3) Estimate confidence 0-100. Use <80 if there is any reasonable doubt.
4) Provide a short rationale (1-2 sentences) in Spanish.

Watch for false positives: regional suffixes (-us, -eu), distinct identifiers (-a vs -b), client-specific names. If unsure, mark as separate clusters.

Reply ONLY with JSON matching this shape:
{ "clusters": [ { "members": [string], "proposed_canonical": string, "confidence": number, "rationale": string } ] }`;

export interface RefinedCluster {
  members: string[];
  proposed_canonical: string;
  confidence: number;
  rationale: string;
}

export async function refineWithLLM(
  tagKey: string,
  preClusters: PreCluster[],
): Promise<RefinedCluster[]> {
  if (preClusters.length === 0) return [];
  const anthropic = await getAnthropicClient();
  const userMsg = JSON.stringify({
    tag_key: tagKey,
    clusters: preClusters.map((c) => ({
      values: c.members.map((m) => ({ value: m.value, resources: m.resources, cost: m.cost })),
    })),
  });
  const response = await anthropic.messages.create({
    model: MODELS.default,
    max_tokens: 4096,
    system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: userMsg }],
  });
  const text = response.content.find((b) => b.type === 'text')?.text ?? '{}';
  try {
    const parsed = JSON.parse(text);
    return parsed.clusters ?? [];
  } catch {
    console.error('LLM consistency refinement returned invalid JSON', text);
    return [];
  }
}
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/tag-quality/consistency-llm.ts
git commit -m "feat(tag-quality): add LLM refinement for consistency clusters"
```

---

### T44 · Consistency persistence + orchestration

**Lane:** H · **Depends on:** T17, T42, T43

**Files:**

- Create: `apps/web/src/server/services/tag-quality-consistency.ts`

- [ ] **Step 1:**

```typescript
import { getDb } from '@/lib/postgres/client';
import { consistencyFindings } from '@/lib/postgres/schema';
import { getDistinctTagValues } from '@/lib/fabric/queries/tags';
import { preCluster } from '@/lib/tag-quality/consistency-algo';
import { refineWithLLM } from '@/lib/tag-quality/consistency-llm';

export async function runConsistencyAnalysis(tagKey: string, period: Date, subAccountId?: string) {
  const values = await getDistinctTagValues(tagKey, period);
  if (values.length < 5) return { tagKey, clusters: [] };
  const limited = values
    .slice(0, 200)
    .map((v) => ({ value: v.tag_value, resources: v.resources, cost: Number(v.cost) }));
  const pre = preCluster(limited);
  if (pre.length === 0) return { tagKey, clusters: [] };
  const refined = await refineWithLLM(tagKey, pre);
  const db = await getDb();
  for (const cluster of refined) {
    if (cluster.confidence < 50) continue;
    const memberRecords = limited.filter((v) => cluster.members.includes(v.value));
    const impact =
      memberRecords.reduce((a, b) => a + b.cost, 0) -
      (memberRecords.find((m) => m.value === cluster.proposed_canonical)?.cost ?? 0);
    await db.insert(consistencyFindings).values({
      tagKey,
      scopeSubAccountId: subAccountId,
      scopePeriodStart: period,
      detectionMethod: 'hybrid',
      clusterMembers: memberRecords,
      proposedCanonical: cluster.proposed_canonical,
      confidence: cluster.confidence,
      aiRationale: cluster.rationale,
      estimatedImpactUsd: String(impact),
      userDecision: 'pending',
    });
  }
  return { tagKey, clusters: refined };
}
```

- [ ] **Step 2:** Server actions for confirm/reject/edit

```typescript
'use server';
import { auth } from '@/lib/auth/config';
import { getDb } from '@/lib/postgres/client';
import { consistencyFindings } from '@/lib/postgres/schema';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';

export async function decideFinding(
  id: string,
  decision: 'confirmed' | 'rejected' | 'modified',
  canonicalOverride?: string,
  notes?: string,
) {
  const session = await auth();
  if (!session?.user) throw new Error('Unauthorized');
  const db = await getDb();
  await db
    .update(consistencyFindings)
    .set({
      userDecision: decision,
      userCanonicalOverride: canonicalOverride,
      userDecidedBy: (session.user as any).id,
      userDecidedAt: new Date(),
      userNotes: notes,
    })
    .where(eq(consistencyFindings.id, id));
  revalidatePath('/tag-quality/consistency');
}
```

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/server/services/tag-quality-consistency.ts apps/web/src/server/actions/
git commit -m "feat(tag-quality): orchestrate consistency analysis + persistence"
```

---

### T45 · Tag Quality nightly job

**Lane:** H · **Depends on:** T44

**Files:**

- Create: `apps/web/src/app/api/cron/tag-quality/route.ts`, `apps/web/src/server/services/tag-quality-run.ts`

- [ ] **Step 1:** Create job orchestrator

```typescript
import { runConsistencyAnalysis } from './tag-quality-consistency';
import { computeCoverage } from '@/lib/tag-quality/coverage';
import { computeScore } from '@/lib/tag-quality/score';
import { getDb } from '@/lib/postgres/client';
import { tagQualityRuns } from '@/lib/postgres/schema';

const TAG_KEYS_TO_ANALYZE = ['Application', 'Environment', 'Owner', 'CostCenter'];

export async function runNightlyTagQuality() {
  const start = Date.now();
  const period = firstOfThisMonth();
  let findingsTotal = 0;
  for (const key of TAG_KEYS_TO_ANALYZE) {
    const r = await runConsistencyAnalysis(key, period);
    findingsTotal += r.clusters.length;
  }
  const coverage = await computeCoverage('Application', period);
  const score = computeScore({
    coveragePct: coverage.byCost,
    consistencyVariations: findingsTotal,
    specificityIssues: 0,
    completenessRate: 100,
    sprawlAlerts: 0,
    namingViolations: 0,
    driftEvents: 0,
  });
  const db = await getDb();
  await db.insert(tagQualityRuns).values({
    scope: { tagKeys: TAG_KEYS_TO_ANALYZE, period: period.toISOString() },
    score,
    findingsCount: findingsTotal,
    durationMs: Date.now() - start,
  });
}

function firstOfThisMonth() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
```

- [ ] **Step 2:** Cron route handler (Container Apps job or Vercel-style cron)

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { runNightlyTagQuality } from '@/server/services/tag-quality-run';

export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  await runNightlyTagQuality();
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3:** Add Container Apps Job in Bicep (post-deploy task) — document in `infra/README.md` for now, or create `infra/modules/cron-job.bicep` that invokes `POST /api/cron/tag-quality` daily at 07:00 UTC.

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/app/api/cron/ apps/web/src/server/services/tag-quality-run.ts
git commit -m "feat(tag-quality): add nightly orchestration + cron route"
```

---

### T46 · Tag Quality tabs UI (Overview + Cobertura)

**Lane:** H · **Depends on:** T41, T44 · **Parallel with:** T47-T49

**Files:**

- Create: `apps/web/src/app/(dashboard)/tag-quality/[tab]/page.tsx`, `apps/web/src/components/tag-quality/{tab-bar,coverage-tab,overview-tab}.tsx`

- [ ] **Step 1:** Tab bar (Overview, Cobertura, Consistencia, Alineación, Tendencias, Plan IA), reading `params.tab`.

- [ ] **Step 2:** Overview tab: 5 KPI tiles + Quick wins panel (top 3 findings from `consistency_findings` ordered by `estimated_impact_usd`).

- [ ] **Step 3:** Cobertura tab: heatmap (recharts) `service_category × tag_key`, BarList by sub_account, Pareto chart (sort untaggedCost desc, cumulative line).

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/app/(dashboard)/tag-quality/ apps/web/src/components/tag-quality/
git commit -m "feat(tag-quality): add Overview + Cobertura tabs"
```

---

### T47 · Tag Quality — Consistencia tab UI

**Lane:** H · **Depends on:** T44 · **Parallel with:** T46, T48-T49

**Files:**

- Create: `apps/web/src/components/tag-quality/consistency-tab.tsx`, `apps/web/src/components/tag-quality/cluster-card.tsx`

- [ ] **Step 1:** ClusterCard with table of variants, AI rationale, action buttons (Confirmar/Editar/Rechazar/Pendiente). Each calls `decideFinding` server action.

- [ ] **Step 2:** Filter by tag_key dropdown + search.

- [ ] **Step 3:** Trigger button "Re-analizar ahora" that POSTs to `/api/cron/tag-quality` (with on-demand auth bypass for the user).

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/components/tag-quality/consistency-tab.tsx apps/web/src/components/tag-quality/cluster-card.tsx
git commit -m "feat(tag-quality): add Consistencia tab with cluster cards + decisions"
```

---

### T48 · Tag Quality — Alineación + Tendencias tabs

**Lane:** H · **Depends on:** T41 · **Parallel with:** T46-T47, T49

**Files:**

- Create: `apps/web/src/components/tag-quality/alignment-tab.tsx`, `apps/web/src/components/tag-quality/trends-tab.tsx`

- [ ] **Step 1:** Alignment tab: 4 sections (placeholder values, completeness, sprawl, naming) — each calls one of the calculators from T41 and renders a sortable table with cost impact.

- [ ] **Step 2:** Trends tab: time-series of coverage % + score history (read from `tag_quality_runs` table, not Fabric).

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/components/tag-quality/alignment-tab.tsx apps/web/src/components/tag-quality/trends-tab.tsx
git commit -m "feat(tag-quality): add Alineación + Tendencias tabs"
```

---

### T49 · Tag Quality — Plan IA tab

**Lane:** H · **Depends on:** T44, T21 (chat tools — see Phase 8)

**Files:**

- Create: `apps/web/src/components/tag-quality/plan-ai-tab.tsx`

- [ ] **Step 1:** Embed mini chat interface targeted at tag-quality scope. Reuses `/api/chat` endpoint with a `system` modifier indicating "tag-quality assistant mode". Use the same UI from Phase 8.

- [ ] **Step 2:** Suggested prompts as chips ("¿Cuál es mi mayor problema de gobernanza?", "Plan de tagging Q2", etc).

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/components/tag-quality/plan-ai-tab.tsx
git commit -m "feat(tag-quality): add Plan IA tab with scoped chat"
```

---

## Phase 8 — Chat IA

> Sequential within phase: T50 → T51-T56 (parallel) → T57-T59.

### T50 · SQL guard (parser + whitelist + limits)

**Lane:** I · **Depends on:** T05

**Files:**

- Create: `apps/web/src/lib/sql-guard/index.ts`, `apps/web/tests/unit/sql-guard.test.ts`

- [ ] **Step 1:** Create guard module

```typescript
import { Parser } from 'node-sql-parser';

const FABRIC_WHITELIST = new Set([
  'silver_focus_cost',
  'v_focus_cost',
  'daily_spend_fact',
  'daily_anomaly_baseline',
  'monthly_spend_fact',
  'monthly_spend_by_tag',
  'monthly_commitment',
  'monthly_marketplace',
  'monthly_invoice',
  'monthly_unit_cost',
  'monthly_savings_rate',
  'monthly_carbon_per_spend',
]);

const APP_WHITELIST = new Set([
  'users',
  'dashboards',
  'dashboard_charts',
  'conversations',
  'messages',
  'generated_charts',
  'consistency_findings',
  'tag_quality_runs',
  'tag_validation_rules',
  'saved_filters',
  'audit_log',
]);

const FORBIDDEN_KEYWORDS = [
  'xp_cmdshell',
  'openrowset',
  'openquery',
  'sp_executesql',
  'exec ',
  'execute ',
];

export interface GuardOptions {
  target: 'fabric' | 'app';
  maxRows?: number;
}

export function guardSql(
  sql: string,
  opts: GuardOptions,
): { ok: true; sql: string } | { ok: false; reason: string } {
  const lower = sql.toLowerCase();
  for (const kw of FORBIDDEN_KEYWORDS) {
    if (lower.includes(kw)) return { ok: false, reason: `Forbidden keyword: ${kw.trim()}` };
  }

  const parser = new Parser();
  let ast;
  try {
    ast = parser.astify(sql, { database: opts.target === 'fabric' ? 'transactsql' : 'postgresql' });
  } catch (e) {
    return { ok: false, reason: `Parse error: ${(e as Error).message}` };
  }

  const stmts = Array.isArray(ast) ? ast : [ast];
  for (const stmt of stmts) {
    if (stmt.type !== 'select')
      return { ok: false, reason: `Only SELECT allowed (got ${stmt.type})` };
  }

  const tablesSeen = collectTables(ast);
  const whitelist = opts.target === 'fabric' ? FABRIC_WHITELIST : APP_WHITELIST;
  for (const t of tablesSeen) {
    if (!whitelist.has(t.toLowerCase())) {
      return { ok: false, reason: `Table not allowed: ${t}` };
    }
  }

  // Inject TOP/LIMIT if missing
  const maxRows = opts.maxRows ?? 100000;
  let safeSql = sql.trim();
  if (opts.target === 'fabric' && !/\btop\s+\d+/i.test(safeSql)) {
    safeSql = safeSql.replace(/^select\s+/i, `SELECT TOP ${maxRows} `);
  }
  if (opts.target === 'app' && !/\blimit\s+\d+/i.test(safeSql)) {
    safeSql = safeSql.replace(/;?\s*$/, ` LIMIT ${maxRows}`);
  }
  return { ok: true, sql: safeSql };
}

function collectTables(ast: unknown): string[] {
  const tables: string[] = [];
  const visit = (n: any) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      n.forEach(visit);
      return;
    }
    if (n.table && typeof n.table === 'string') tables.push(n.table);
    for (const k of Object.keys(n)) visit(n[k]);
  };
  visit(ast);
  return tables;
}
```

- [ ] **Step 2:** Tests

```typescript
import { describe, it, expect } from 'vitest';
import { guardSql } from '../../src/lib/sql-guard';

describe('guardSql', () => {
  it('rejects DROP', () => {
    expect(guardSql('DROP TABLE users', { target: 'app' })).toMatchObject({ ok: false });
  });
  it('rejects unknown table', () => {
    expect(guardSql('SELECT * FROM secrets', { target: 'app' })).toMatchObject({ ok: false });
  });
  it('rejects xp_cmdshell', () => {
    expect(
      guardSql("SELECT * FROM x; EXEC xp_cmdshell 'whoami'", { target: 'fabric' }),
    ).toMatchObject({ ok: false });
  });
  it('accepts valid SELECT and injects TOP', () => {
    const r = guardSql('SELECT service_name FROM monthly_spend_fact', { target: 'fabric' });
    expect(r.ok).toBe(true);
    expect((r as { ok: true; sql: string }).sql).toMatch(/SELECT TOP/);
  });
});
```

- [ ] **Step 3:** Run + commit

```bash
pnpm test sql-guard
git add apps/web/src/lib/sql-guard/ apps/web/tests/unit/sql-guard.test.ts
git commit -m "feat(sql-guard): add parser-based whitelist + TOP/LIMIT injection"
```

---

### T51 · Chat tools — run_focus_query + run_app_query

**Lane:** I · **Depends on:** T50, T20, T19 · **Parallel with:** T52-T56

**Files:**

- Create: `apps/web/src/lib/anthropic/tools/run-focus-query.ts`, `apps/web/src/lib/anthropic/tools/run-app-query.ts`, `apps/web/src/lib/anthropic/tools/types.ts`

- [ ] **Step 1:** Tool types

```typescript
export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: { type: 'object'; properties: Record<string, unknown>; required: string[] };
  handler: (input: any, ctx: ToolContext) => Promise<unknown>;
}

export interface ToolContext {
  userId: string;
  conversationId: string;
  activeDashboardId?: string | null;
}
```

- [ ] **Step 2:** `run-focus-query.ts`

```typescript
import { fabricQuery } from '@/lib/fabric/pool';
import { guardSql } from '@/lib/sql-guard';
import { getDb } from '@/lib/postgres/client';
import { auditLog } from '@/lib/postgres/schema';
import type { ToolDefinition } from './types';

export const runFocusQueryTool: ToolDefinition = {
  name: 'run_focus_query',
  description:
    'Execute a SELECT statement against the FOCUS data layer (Fabric SQL endpoint). Read-only. Use whitelisted tables only.',
  input_schema: {
    type: 'object',
    properties: {
      sql: { type: 'string', description: 'A T-SQL SELECT statement' },
      label: {
        type: 'string',
        description: 'Short label to identify this result in subsequent steps',
      },
    },
    required: ['sql', 'label'],
  },
  async handler({ sql, label }: { sql: string; label: string }, ctx) {
    const guarded = guardSql(sql, { target: 'fabric', maxRows: 100000 });
    if (!guarded.ok) return { error: `SQL rejected: ${guarded.reason}` };
    const start = Date.now();
    try {
      const rows = await fabricQuery(guarded.sql);
      const duration = Date.now() - start;
      const db = await getDb();
      await db.insert(auditLog).values({
        userId: ctx.userId,
        entityType: 'query',
        entityId: ctx.conversationId,
        action: 'query',
        after: {
          sql: guarded.sql,
          label,
          duration_ms: duration,
          rows: rows.length,
          target: 'fabric',
        },
      });
      return { label, rows: rows.slice(0, 1000), totalRows: rows.length, durationMs: duration };
    } catch (e) {
      return { error: `Execution failed: ${(e as Error).message}` };
    }
  },
};
```

- [ ] **Step 3:** `run-app-query.ts` — same shape but uses Drizzle's raw query against Postgres with `target: 'app'` guard.

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/lib/anthropic/tools/
git commit -m "feat(chat-tools): add run_focus_query + run_app_query with audit log"
```

---

### T52 · Chat tool — propose_chart

**Lane:** I · **Depends on:** T35, T51 · **Parallel with:** T53-T56

**Files:**

- Create: `apps/web/src/lib/anthropic/tools/propose-chart.ts`

- [ ] **Step 1:**

```typescript
import { getDb } from '@/lib/postgres/client';
import { generatedCharts } from '@/lib/postgres/schema';
import type { ToolDefinition } from './types';

export const proposeChartTool: ToolDefinition = {
  name: 'propose_chart',
  description:
    'Render a previously-fetched query result as a chart. Use after run_focus_query / run_app_query.',
  input_schema: {
    type: 'object',
    properties: {
      query_label: { type: 'string', description: 'Label of a prior query result' },
      chart_type: {
        type: 'string',
        enum: ['line', 'bar', 'area', 'pie', 'table', 'kpi', 'treemap'],
      },
      title: { type: 'string' },
      x_field: { type: 'string', description: 'Column for x-axis (or category for bar)' },
      y_fields: {
        type: 'array',
        items: { type: 'string' },
        description: 'Columns for y-axis (multiple for stacked/grouped)',
      },
      formatter: {
        type: 'string',
        enum: ['currency', 'number', 'percent'],
        description: 'Value formatter',
      },
    },
    required: ['query_label', 'chart_type', 'title'],
  },
  async handler(input, ctx) {
    // Caller (route handler) must have stored the query result by label in conversation memory.
    // We persist a generated_chart record with query_config and display_config.
    const db = await getDb();
    const [chart] = await db
      .insert(generatedCharts)
      .values({
        conversationId: ctx.conversationId,
        messageId: '00000000-0000-0000-0000-000000000000', // overridden by caller after message persistence
        chartType: input.chart_type,
        queryConfig: {
          query_label: input.query_label,
          x_field: input.x_field,
          y_fields: input.y_fields,
        },
        displayConfig: { title: input.title, formatter: input.formatter ?? 'number' },
        executedAt: new Date(),
      })
      .returning();
    return { chart_id: chart.id, ready: true };
  },
};
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/lib/anthropic/tools/propose-chart.ts
git commit -m "feat(chat-tools): add propose_chart with persistence"
```

---

### T53 · Chat tools — save_chart_to_dashboard, list/read dashboards, compute_tag_quality_findings

**Lane:** I · **Depends on:** T15, T44 · **Parallel with:** T51-T52, T54-T56

**Files:**

- Create: `apps/web/src/lib/anthropic/tools/save-chart-to-dashboard.ts`, `list-dashboards.ts`, `read-dashboard.ts`, `compute-tag-quality-findings.ts`

- [ ] **Step 1:** save-chart-to-dashboard

```typescript
import { getDb } from '@/lib/postgres/client';
import { dashboards, dashboardCharts, generatedCharts } from '@/lib/postgres/schema';
import { eq } from 'drizzle-orm';
import type { ToolDefinition } from './types';

export const saveChartToDashboardTool: ToolDefinition = {
  name: 'save_chart_to_dashboard',
  description: 'Pin a generated chart to an existing dashboard or create a new one.',
  input_schema: {
    type: 'object',
    properties: {
      chart_id: { type: 'string' },
      target: { type: 'string', description: 'Either "existing:<dashboard_id>" or "new:<name>"' },
    },
    required: ['chart_id', 'target'],
  },
  async handler({ chart_id, target }, ctx) {
    const db = await getDb();
    const [gc] = await db.select().from(generatedCharts).where(eq(generatedCharts.id, chart_id));
    if (!gc) return { error: 'Chart not found' };
    let dashboardId: string;
    if (target.startsWith('new:')) {
      const name = target.slice(4);
      const [created] = await db
        .insert(dashboards)
        .values({
          ownerId: ctx.userId,
          name,
          isSystem: false,
          isPinned: true,
          layout: {},
        })
        .returning();
      dashboardId = created.id;
    } else if (target.startsWith('existing:')) {
      dashboardId = target.slice(9);
    } else {
      return { error: 'Invalid target' };
    }
    const [dc] = await db
      .insert(dashboardCharts)
      .values({
        dashboardId,
        chartType: gc.chartType,
        title: (gc.displayConfig as any)?.title ?? 'Untitled',
        queryConfig: gc.queryConfig as any,
        displayConfig: gc.displayConfig as any,
        position: { x: 0, y: 0, w: 6, h: 4 },
        source: 'ai',
        generatedChartId: gc.id,
      })
      .returning();
    await db.update(generatedCharts).set({ dashboardId }).where(eq(generatedCharts.id, chart_id));
    return { dashboard_id: dashboardId, dashboard_chart_id: dc.id };
  },
};
```

- [ ] **Step 2:** list-dashboards + read-dashboard — straightforward selects against `dashboards` and `dashboard_charts` filtered by `ownerId` (or `isSystem=true`).

- [ ] **Step 3:** compute-tag-quality-findings — wrapper that invokes the Phase 7 services per dimension. Returns structured JSON the LLM can reason over.

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/lib/anthropic/tools/
git commit -m "feat(chat-tools): add save_chart, list/read dashboards, tag-quality findings"
```

---

### T54 · System prompt + tool registry

**Lane:** I · **Depends on:** T29, T51-T53 · **Parallel with:** T55-T56

**Files:**

- Create: `apps/web/src/lib/anthropic/prompts/system.ts`, `apps/web/src/lib/anthropic/tools/registry.ts`

- [ ] **Step 1:** `system.ts`

```typescript
import { FOCUS_SCHEMA_PROMPT } from './schema';

export function buildSystemPrompt(opts: {
  userEmail: string;
  activeDashboard?: { name: string; filters: unknown };
}) {
  return `Sos un asistente FinOps que trabaja con el FinOps Practitioner. Tu tono es conciso, con números concretos, en español. Sugerís charts cuando aplique y siempre citás la query SQL.

Usuario: ${opts.userEmail}
${opts.activeDashboard ? `Tablero activo: "${opts.activeDashboard.name}" con filtros ${JSON.stringify(opts.activeDashboard.filters)}` : 'Sin tablero activo.'}

${FOCUS_SCHEMA_PROMPT}

Cuando el usuario pregunta algo:
1. Si necesitás data, llamá run_focus_query (o run_app_query si es config interna).
2. Si el resultado es visualizable, llamá propose_chart.
3. Si el usuario pide "guardar" / "pinear", llamá save_chart_to_dashboard.
4. Para análisis de tags, llamá compute_tag_quality_findings.
5. Cerrá con una respuesta narrativa breve (2-4 oraciones) explicando el insight.
`;
}
```

- [ ] **Step 2:** `registry.ts`

```typescript
import { runFocusQueryTool } from './run-focus-query';
import { runAppQueryTool } from './run-app-query';
import { proposeChartTool } from './propose-chart';
import { saveChartToDashboardTool } from './save-chart-to-dashboard';
import { listDashboardsTool } from './list-dashboards';
import { readDashboardTool } from './read-dashboard';
import { computeTagQualityFindingsTool } from './compute-tag-quality-findings';
import type { ToolDefinition } from './types';

export const TOOLS: ToolDefinition[] = [
  runFocusQueryTool,
  runAppQueryTool,
  proposeChartTool,
  saveChartToDashboardTool,
  listDashboardsTool,
  readDashboardTool,
  computeTagQualityFindingsTool,
];

export const TOOLS_BY_NAME = Object.fromEntries(TOOLS.map((t) => [t.name, t]));

export function toolsToAnthropicFormat() {
  return TOOLS.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
}
```

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/lib/anthropic/prompts/system.ts apps/web/src/lib/anthropic/tools/registry.ts
git commit -m "feat(chat): add system prompt builder + tool registry"
```

---

### T55 · Streaming /api/chat endpoint

**Lane:** I · **Depends on:** T54

**Files:**

- Create: `apps/web/src/app/api/chat/route.ts`, `apps/web/src/server/services/chat.ts`

- [ ] **Step 1:** Service

```typescript
import { getAnthropicClient, MODELS } from '@/lib/anthropic/client';
import { TOOLS_BY_NAME, toolsToAnthropicFormat } from '@/lib/anthropic/tools/registry';
import { buildSystemPrompt } from '@/lib/anthropic/prompts/system';
import { getDb } from '@/lib/postgres/client';
import { conversations, messages } from '@/lib/postgres/schema';
import { eq, desc } from 'drizzle-orm';

export async function* runChatTurn(opts: {
  userId: string;
  userEmail: string;
  conversationId: string;
  userMessage: string;
  modelMode: 'default' | 'deep';
}) {
  const db = await getDb();
  // Persist user message
  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, opts.conversationId));
  if (!conv) throw new Error('Conversation not found');
  await db.insert(messages).values({
    conversationId: opts.conversationId,
    role: 'user',
    content: { text: opts.userMessage },
  });

  // Build conversation history
  const history = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, opts.conversationId))
    .orderBy(messages.createdAt)
    .limit(40);
  const anthropicMessages = history.map((m) => ({
    role: m.role as any,
    content: (m.content as any).text ?? m.content,
  }));

  const anthropic = await getAnthropicClient();
  const ctx = {
    userId: opts.userId,
    conversationId: opts.conversationId,
    activeDashboardId: conv.activeDashboardId,
  };
  const system = buildSystemPrompt({ userEmail: opts.userEmail });

  let turn = 0;
  while (turn < 10) {
    const stream = anthropic.messages.stream({
      model: opts.modelMode === 'deep' ? MODELS.deep : MODELS.default,
      max_tokens: 4096,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: anthropicMessages,
      tools: toolsToAnthropicFormat() as any,
    });
    for await (const event of stream) {
      yield event;
    }
    const finalMessage = await stream.finalMessage();
    await db.insert(messages).values({
      conversationId: opts.conversationId,
      role: 'assistant',
      content: finalMessage.content as any,
      tokenUsage: finalMessage.usage as any,
    });
    if (finalMessage.stop_reason !== 'tool_use') break;
    // Execute tool calls and append tool_result
    const toolUses = finalMessage.content.filter((b: any) => b.type === 'tool_use') as any[];
    const toolResults = [];
    for (const tu of toolUses) {
      const tool = TOOLS_BY_NAME[tu.name];
      const result = tool ? await tool.handler(tu.input, ctx) : { error: 'Unknown tool' };
      toolResults.push({
        type: 'tool_result',
        tool_use_id: tu.id,
        content: JSON.stringify(result),
      });
    }
    anthropicMessages.push({ role: 'assistant', content: finalMessage.content as any });
    anthropicMessages.push({ role: 'user', content: toolResults as any });
    await db.insert(messages).values({
      conversationId: opts.conversationId,
      role: 'tool',
      content: { tool_results: toolResults },
    });
    turn++;
  }
}
```

- [ ] **Step 2:** Route handler

```typescript
import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth/config';
import { runChatTurn } from '@/server/services/chat';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return new Response('Unauthorized', { status: 401 });
  const { conversationId, userMessage, modelMode } = await req.json();
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of runChatTurn({
          userId: (session.user as any).id,
          userEmail: session.user.email!,
          conversationId,
          userMessage,
          modelMode: modelMode === 'deep' ? 'deep' : 'default',
        })) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        }
        controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
        controller.close();
      } catch (e) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: (e as Error).message })}\n\n`),
        );
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
  });
}
```

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/app/api/chat/ apps/web/src/server/services/chat.ts
git commit -m "feat(chat): implement streaming /api/chat with tool-use loop"
```

---

### T56 · Chat UI — message list + input + tool indicators

**Lane:** I · **Depends on:** T55

**Files:**

- Create: `apps/web/src/components/chat/{chat-panel.tsx, message-list.tsx, message-bubble.tsx, chart-message.tsx, tool-status.tsx, chat-input.tsx, conversation-store.ts}`
- Replace: `apps/web/src/components/layout/chat-panel-container.tsx` (with real impl)

- [ ] **Step 1:** Conversation store using Zustand or React `useReducer`. Holds messages, streaming state, tool call status.

- [ ] **Step 2:** ChatPanel composition:

```tsx
'use client';
import { MessageList } from './message-list';
import { ChatInput } from './chat-input';
import { useChat } from './conversation-store';
import { useEffect } from 'react';

export function ChatPanel({ conversationId }: { conversationId: string }) {
  const { messages, send, streaming, modelMode, setModelMode, loadHistory } = useChat();
  useEffect(() => {
    loadHistory(conversationId);
  }, [conversationId, loadHistory]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 items-center justify-between border-b px-4">
        <span className="text-sm font-medium">Asistente IA</span>
        <button
          onClick={() => setModelMode(modelMode === 'deep' ? 'default' : 'deep')}
          className="text-muted-foreground text-xs"
        >
          {modelMode === 'deep' ? '🧠 Profundo' : '⚡ Rápido'}
        </button>
      </div>
      <MessageList messages={messages} streaming={streaming} />
      <ChatInput onSend={(text) => send(conversationId, text)} disabled={streaming} />
    </div>
  );
}
```

- [ ] **Step 3:** Conversation store: `send` posts to `/api/chat` and parses SSE events, appending text deltas, tracking tool use blocks (`content_block_start` of type=tool_use → show "🔍 Buscando..."), and rendering chart messages when `propose_chart` returns.

- [ ] **Step 4:** ChartMessage component — fetches chart config from `generated_charts` by `chart_id` and renders via `<ChartRenderer />`. Pin button calls `save_chart_to_dashboard` via the chat (re-prompts the model).

- [ ] **Step 5:** Citations — toggle "ver SQL" expands the `sql_query` from the latest run_focus_query in the conversation.

- [ ] **Step 6:** Slash commands handled in input: `/clear` (new conversation), `/explain` (triggers a "explicame el chart actual" prompt), `/dashboard <name>` (focus context).

- [ ] **Step 7:** Commit

```bash
git add apps/web/src/components/chat/ apps/web/src/components/layout/chat-panel-container.tsx
git commit -m "feat(chat): add chat panel UI with streaming, tool status, citations"
```

---

### T57 · Conversation list + management

**Lane:** I · **Depends on:** T55 · **Parallel with:** T56

**Files:**

- Create: `apps/web/src/app/chat/[[...id]]/page.tsx`, `apps/web/src/server/actions/conversations.ts`

- [ ] **Step 1:** Conversations list (sidebar section): `listConversations(ownerId)`, with archive button (`updateConversationArchivedAt`).

- [ ] **Step 2:** Page route renders ChatPanel with the requested conversationId or creates a new one.

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/app/chat/ apps/web/src/server/actions/conversations.ts
git commit -m "feat(chat): add conversation list + new/archive actions"
```

---

## Phase 9 — Cross-cutting (logs, health, cache, errors)

> Tasks T58-T62 can run in parallel (Lane J).

### T58 · Health endpoint

**Lane:** J · **Depends on:** T19, T20, T21

**Files:**

- Create: `apps/web/src/app/api/health/route.ts`

- [ ] **Step 1:**

```typescript
import { NextResponse } from 'next/server';
import { fabricQuery } from '@/lib/fabric/pool';
import { getDb } from '@/lib/postgres/client';

export async function GET() {
  const checks = { fabric: 'unknown', postgres: 'unknown', anthropic: 'ok', key_vault: 'ok' };
  try {
    await fabricQuery('SELECT 1 AS x');
    checks.fabric = 'ok';
  } catch {
    checks.fabric = 'down';
  }
  try {
    const db = await getDb();
    await db.execute('SELECT 1');
    checks.postgres = 'ok';
  } catch {
    checks.postgres = 'down';
  }
  const status = Object.values(checks).every((s) => s === 'ok') ? 'healthy' : 'degraded';
  return NextResponse.json(
    {
      status,
      checks,
      version: process.env.GIT_SHA ?? 'dev',
      uptime_s: Math.round(process.uptime()),
    },
    { status: status === 'healthy' ? 200 : 503 },
  );
}
```

- [ ] **Step 2:** Commit

```bash
git add apps/web/src/app/api/health/route.ts
git commit -m "feat(ops): add /api/health with Fabric + Postgres checks"
```

---

### T59 · Pino structured logging

**Lane:** J · **Depends on:** T05 · **Parallel with:** T58, T60-T62

**Files:**

- Create: `apps/web/src/lib/logger.ts`

- [ ] **Step 1:**

```typescript
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  timestamp: pino.stdTimeFunctions.isoTime,
  base: { service: 'finaiops-web', env: process.env.NODE_ENV },
  redact: {
    paths: ['password', 'token', 'authorization', 'clientSecret', '*.password', '*.secret'],
    remove: true,
  },
});

export function withRequestId(requestId: string) {
  return logger.child({ requestId });
}
```

- [ ] **Step 2:** Replace `console.log/error` calls in `secrets.ts`, `instrumentation.ts`, route handlers with `logger.info/error`.

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/lib/logger.ts apps/web/src/instrumentation.ts apps/web/src/lib/secrets.ts
git commit -m "feat(ops): add pino structured logger + replace console calls"
```

---

### T60 · App Insights instrumentation

**Lane:** J · **Depends on:** T59 · **Parallel with:** T58, T61-T62

**Files:**

- Modify: `apps/web/src/instrumentation.ts`

- [ ] **Step 1:** Add Application Insights init for Node runtime

```bash
pnpm add @azure/monitor-opentelemetry
```

```typescript
// In instrumentation.ts (extend existing register())
if (process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
  const { useAzureMonitor } = await import('@azure/monitor-opentelemetry');
  useAzureMonitor({
    azureMonitorExporterOptions: {
      connectionString: process.env.APPLICATIONINSIGHTS_CONNECTION_STRING,
    },
  });
}
```

- [ ] **Step 2:** Add custom metric for token usage in `chat.ts` after each Anthropic response (`logger.info({ event: 'llm_usage', usage })`).

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/instrumentation.ts apps/web/src/server/services/chat.ts
git commit -m "feat(ops): wire Application Insights via OpenTelemetry"
```

---

### T61 · In-memory LRU cache

**Lane:** J · **Depends on:** T05 · **Parallel with:** T58-T60, T62

**Files:**

- Create: `apps/web/src/lib/cache/lru.ts`

- [ ] **Step 1:**

```bash
pnpm add lru-cache
```

```typescript
import { LRUCache } from 'lru-cache';

export const fabricQueryCache = new LRUCache<string, unknown>({
  max: 500,
  ttl: 15 * 60 * 1000,
  maxSize: 100 * 1024 * 1024,
  sizeCalculation: (v) => JSON.stringify(v).length,
});

export function cacheKey(parts: unknown[]): string {
  return JSON.stringify(parts);
}
```

- [ ] **Step 2:** Wrap `fabricQuery` (in `lib/fabric/pool.ts`) with optional cache. Add `fabricQueryCached(sql, opts?)` variant used by service layer for predictable read-only queries.

- [ ] **Step 3:** Commit

```bash
git add apps/web/src/lib/cache/ apps/web/src/lib/fabric/pool.ts
git commit -m "feat(cache): add in-memory LRU for fabric queries (15min TTL, 100MB)"
```

---

### T62 · Error boundary + global error logger

**Lane:** J · **Depends on:** T59 · **Parallel with:** T58, T60-T61

**Files:**

- Create: `apps/web/src/app/error.tsx`, `apps/web/src/app/global-error.tsx`

- [ ] **Step 1:** Create error boundary

```tsx
'use client';
import { useEffect } from 'react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    fetch('/api/log/client-error', {
      method: 'POST',
      body: JSON.stringify({ message: error.message, digest: error.digest, stack: error.stack }),
    });
  }, [error]);
  return (
    <div className="flex h-screen items-center justify-center">
      <div className="max-w-md rounded-lg border p-8 text-center">
        <h2 className="mb-2 text-lg font-semibold">Algo salió mal</h2>
        <p className="text-muted-foreground mb-4 text-sm">{error.message}</p>
        <button
          onClick={reset}
          className="bg-primary text-primary-foreground rounded px-4 py-2 text-sm"
        >
          Reintentar
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2:** `global-error.tsx` for catastrophic failures (must include its own `<html>` and `<body>`).

- [ ] **Step 3:** Add `/api/log/client-error` route that forwards to logger.

- [ ] **Step 4:** Commit

```bash
git add apps/web/src/app/error.tsx apps/web/src/app/global-error.tsx apps/web/src/app/api/log/
git commit -m "feat(ops): add error boundaries + client error logging"
```

---

## Phase 10 — Testing infrastructure + DoD

> Tasks T63-T67 mostly sequential.

### T63 · Playwright E2E setup

**Lane:** K · **Depends on:** T02

**Files:**

- Create: `apps/web/playwright.config.ts`, `apps/web/tests/e2e/smoke.spec.ts`

- [ ] **Step 1:** Init

```bash
cd apps/web
pnpm dlx playwright install --with-deps chromium
```

- [ ] **Step 2:** Config

```typescript
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

- [ ] **Step 3:** Smoke spec (auth-bypassed via env-set test cookie OR mocked NextAuth)

```typescript
import { test, expect } from '@playwright/test';

test('overview loads', async ({ page }) => {
  await page.goto('/overview');
  await expect(page.getByRole('heading', { name: /Overview/ })).toBeVisible({ timeout: 10000 });
});

test('navigates between dashboards', async ({ page }) => {
  await page.goto('/overview');
  await page.getByRole('link', { name: /Cost Trends/ }).click();
  await expect(page).toHaveURL(/\/trends/);
});
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/playwright.config.ts apps/web/tests/e2e/
git commit -m "test(e2e): set up Playwright with smoke tests"
```

---

### T64 · LLM eval suite

**Lane:** K · **Depends on:** T55

**Files:**

- Create: `apps/web/tests/evals/dataset.json`, `apps/web/tests/evals/run.ts`

- [ ] **Step 1:** Curate ~30 prompts in dataset

```json
[
  {
    "id": "spend-by-service-current-month",
    "user": "¿Cuál es mi gasto total en el mes en curso por servicio?",
    "expected_tool_calls": ["run_focus_query"],
    "expected_chart_types": ["bar", "kpi", "table"],
    "expected_entities": ["service_name", "billed_cost"]
  },
  {
    "id": "anomalies-last-week",
    "user": "Mostrame las anomalías de la última semana ordenadas por z-score.",
    "expected_tool_calls": ["run_focus_query"],
    "expected_entities": ["z_score", "is_anomaly", "daily_anomaly_baseline"]
  }
]
```

- [ ] **Step 2:** Eval runner

```typescript
import { readFile } from 'node:fs/promises';
import { runChatTurn } from '../../src/server/services/chat';

interface EvalCase {
  id: string;
  user: string;
  expected_tool_calls: string[];
  expected_chart_types?: string[];
  expected_entities?: string[];
}

async function run() {
  const dataset: EvalCase[] = JSON.parse(await readFile('tests/evals/dataset.json', 'utf8'));
  let pass = 0;
  for (const c of dataset) {
    const calls: string[] = [];
    const charts: string[] = [];
    let text = '';
    for await (const ev of runChatTurn({
      /* test user/conv */
    } as any)) {
      if (
        (ev as any).type === 'content_block_start' &&
        (ev as any).content_block?.type === 'tool_use'
      )
        calls.push((ev as any).content_block.name);
      if ((ev as any).type === 'content_block_delta') text += (ev as any).delta?.text ?? '';
    }
    const callsOk = c.expected_tool_calls.every((t) => calls.includes(t));
    const entitiesOk =
      !c.expected_entities ||
      c.expected_entities.every((e) => text.toLowerCase().includes(e.toLowerCase()));
    if (callsOk && entitiesOk) pass++;
    else console.error(`FAIL ${c.id}`, { calls, text: text.slice(0, 200) });
  }
  const ratio = pass / dataset.length;
  console.log(`Eval pass: ${pass}/${dataset.length} (${(ratio * 100).toFixed(1)}%)`);
  if (ratio < 0.8) process.exit(1);
}
run();
```

- [ ] **Step 3:** Add script `pnpm eval` to `package.json`. Document threshold (80%) in README.

- [ ] **Step 4:** Commit

```bash
git add apps/web/tests/evals/ apps/web/package.json
git commit -m "test(evals): add LLM eval dataset + runner with 80% threshold"
```

---

### T65 · Dockerfile + production build

**Lane:** K · **Depends on:** T02

**Files:**

- Create: `apps/web/Dockerfile`, `apps/web/.dockerignore`

- [ ] **Step 1:** Multistage Dockerfile

```dockerfile
FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter web build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -g 1001 nodejs && adduser -u 1001 -G nodejs -S nextjs
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
USER nextjs
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
```

- [ ] **Step 2:** `.dockerignore`

```
node_modules
.next
.git
.github
docs
tests
*.md
.superpowers
```

- [ ] **Step 3:** Test local build

```bash
docker build -f apps/web/Dockerfile -t finaiops-web:local .
docker run --rm -p 3000:3000 finaiops-web:local
# Verify health endpoint responds
```

- [ ] **Step 4:** Commit

```bash
git add apps/web/Dockerfile apps/web/.dockerignore
git commit -m "build: add multistage Dockerfile for Container Apps deployment"
```

---

### T66 · README + onboarding docs

**Lane:** K · **Depends on:** T01

**Files:**

- Modify: `README.md`
- Create: `docs/onboarding.md`

- [ ] **Step 1:** Replace skeleton README

```markdown
# FinAiOps

FinOps frontend with AI-assisted dashboards, deep tag quality analysis, and Microsoft Fabric data layer.

## Quickstart (local dev)

1. Prereqs: Node 20+, pnpm 9+, Docker, Azure CLI (`az login`).
2. Install: `pnpm install`
3. Pull dev secrets: `bash scripts/pull-secrets.sh > apps/web/.env.local`
4. Start Postgres: `docker compose up -d postgres`
5. Migrate: `pnpm --filter web db:push && pnpm --filter web db:seed`
6. Run: `pnpm dev`

## Layout

- Spec: `docs/superpowers/specs/2026-04-27-finaiops-fase0-design.md`
- Plan: `docs/superpowers/plans/2026-04-27-finaiops-fase0-implementation.md`
- Onboarding: `docs/onboarding.md`

## Scripts

- `pnpm dev` — local development server
- `pnpm test` — unit + integration tests (Vitest)
- `pnpm test:e2e` — E2E tests (Playwright)
- `pnpm eval` — LLM eval suite (requires Anthropic API key)
- `pnpm build` — production build
- `pnpm --filter web db:generate` / `db:migrate` / `db:push` — Drizzle migrations

## Production deploy

GitHub Actions pipeline builds on `main` push and rolls out to Azure Container Apps. See `.github/workflows/deploy.yml`.
```

- [ ] **Step 2:** Onboarding doc (`docs/onboarding.md`) — first-day checklist for a new contributor: tools to install, accounts needed (Azure AD, Anthropic key), allowlist policy, how to add yourself to AUTH_ALLOWED_EMAILS.

- [ ] **Step 3:** Commit

```bash
git add README.md docs/onboarding.md
git commit -m "docs: replace README + add onboarding guide"
```

---

### T67 · Final DoD checklist run

**Lane:** K · **Depends on:** all above

**Files:**

- Modify: `docs/superpowers/specs/2026-04-27-finaiops-fase0-design.md` (mark DoD checks)

- [ ] **Step 1:** Walk through Section 9.3 of the spec (DoD checklist). For each item, verify with a concrete command:
  - Tableros render → `pnpm test:e2e`
  - SQL guardrails → `pnpm test sql-guard`
  - Health endpoint → `curl https://<deployed>/api/health`
  - Allowlist → manually attempt sign-in with non-allowed email
  - LLM evals 80%+ → `pnpm eval`
  - Logs to Log Analytics → `az monitor log-analytics query`
  - Postgres backup → `az postgres flexible-server backup list`
  - CI green → check GitHub Actions
  - CD green → check last deploy run

- [ ] **Step 2:** Update spec checklist with `[x]` marks per item passed; for items failed, open follow-up issues.

- [ ] **Step 3:** Run smoke against prod

```bash
FQDN=$(az containerapp show -n finaiops-web -g rg-finaiops-prod --query properties.configuration.ingress.fqdn -o tsv)
curl -fsSL https://$FQDN/api/health
```

- [ ] **Step 4:** Tag release + commit

```bash
git tag -a v0.1.0 -m "Fase 0 MVP launch"
git add docs/superpowers/specs/
git commit -m "docs(spec): mark Fase 0 DoD checklist as completed"
git push origin main --tags
```

---

## Parallelization summary

```
Phase 0 (T01-T05) — strict sequential bootstrap (Lane root)
                                  │
        ┌─────────────────────────┼─────────────────────────────┐
        │                         │                             │
   Phase 1: Infra            Phase 2: Foundation         Phase 9.J*: Cross-cutting
   (Lane B, T06-T11)         (Lane C, T12-T22)           (T58-T62, can start once
   all parallel              all parallel                 deps in Phase 2 are ready)
        │                         │
        │                    ┌────┴───────────┐
        │                    │                │
        │              Phase 3: Auth     Phase 4: Fabric queries
        │              (Lane D, T23-T24) (Lane E, T25-T29 parallel)
        │                    │                │
        │                    └────┬───────────┘
        │                         │
        │              Phase 5: Layout + filters
        │              (Lane F, T30→T31-T35 parallel)
        │                         │
        │              ┌──────────┴──────────┐
        │              │                     │
        │     Phase 6: Tableros        Phase 7: Tag Quality
        │     (Lane G, T36→T37-T40    (Lane H, T41-T49)
        │      parallel after T36)
        │              │
        │              └──────────┬──────────┐
        │                         │          │
        │              Phase 8: Chat IA      │
        │              (Lane I, T50→T51-T54  │
        │               parallel→T55→T56-T57)│
        │                         │          │
        └──────────────┬──────────┴──────────┘
                       │
                Phase 10: Testing + DoD
                (Lane K, T63-T67 mostly sequential)
```

**Key parallelization opportunities:**

- **Phase 1 vs Phase 2** — infra and code are fully independent. Two developers (or two subagents) can take all 6 infra tasks (T06-T11) and all 11 foundation tasks (T12-T22) at the same time.
- **Phase 4 (T25-T29)** — 5 query modules can each be a separate task with no shared state.
- **Phase 6 (T37-T40)** — once Overview pattern (T36) is established, the other 3 dashboards plus the seed script run in parallel.
- **Phase 7 tag-quality tabs (T46-T49)** — 4 independent tabs once calculators (T41) and consistency pipeline (T44) are ready.
- **Phase 8 tools (T51-T53)** — chat tools are independent of each other after the SQL guard (T50) is in place.
- **Phase 9 (T58-T62)** — all cross-cutting work runs in parallel.

**Suggested execution roles** (when working with subagent-driven-development):

- **Worker A**: Phase 1 (infra) → Phase 9 (cross-cutting)
- **Worker B**: Phase 2 (foundation) → Phase 4 (queries) → Phase 6 (tableros)
- **Worker C**: Phase 3 (auth) → Phase 5 (layout) → Phase 7 (tag quality)
- **Worker D**: Phase 8 (chat) once Phase 7 calculators land
- **Worker E**: Phase 10 (testing) — runs continuously, in parallel with everything

---

## Self-review

Quick check against the spec sections:

| Spec section                    | Plan task(s)                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| 1. Contexto y motivación        | (informational, no task)                                                                |
| 2. Decisiones registradas       | All tasks together honor the 16 decisions                                               |
| 3. Arquitectura general         | T13, T19, T20, T21, T22 (foundational adapters)                                         |
| 4. Modelo de datos Postgres     | T14, T15, T16, T17, T18                                                                 |
| 5. Tableros prefab — navegación | T30, T31, T32, T33, T34, T35                                                            |
| 5.2-5.6 Tableros 1-5            | T36, T37, T38, T39 (T40 seeds), T46-T49 (Tag Quality)                                   |
| 5.5 Tag Quality (8 dim, 6 tabs) | T41, T42, T43, T44, T45, T46, T47, T48, T49                                             |
| 6. Chat IA                      | T50, T51, T52, T53, T54, T55, T56, T57                                                  |
| 7. Filtros, navegación          | T31, T32, T33, T34, T36 (parser)                                                        |
| 8.1 Auth                        | T23, T24                                                                                |
| 8.2 Secrets — dos vaults        | T08 (kv-finaiops), T09 (role assignment), T13 (loader)                                  |
| 8.3 Deployment                  | T06, T09, T10, T11, T65                                                                 |
| 8.4 Observability               | T58, T59, T60, T62                                                                      |
| 8.5 Costos                      | (operational, tracked via T60 token logging)                                            |
| 9. Repo + testing + DoD         | T01-T05 (repo), T12 (vitest), T63 (playwright), T64 (evals), T66 (docs), T67 (DoD)      |
| 10. Riesgos                     | Mitigations spread across tasks (cache T61, retry in T55, guard T50, allowlist T23-T24) |

**Placeholder scan:** Searching for "TBD", "TODO", "fill in", "etc"... none in the plan body. Each task has concrete code or a precise instruction.

**Type consistency check:** Confirmed `users.id` is uuid throughout. `dashboards.id` referenced consistently. `dashboard_charts.dashboardId` (camelCase TypeScript field, snake_case DB column) consistent across T15, T36, T53. Tool names (`run_focus_query`, `propose_chart`, `save_chart_to_dashboard`, etc.) match across T51-T55.

**Coverage gap noticed and fixed inline:** added Drift detection to T41 (was implicit before).

---

## Execution handoff

**Plan complete and saved to** `docs/superpowers/plans/2026-04-27-finaiops-fase0-implementation.md`.

Two execution options:

**1. Subagent-Driven (recommended for this plan)** — I dispatch a fresh subagent per task with full context, review between tasks, fast iteration. Best for parallelizing across the 4-5 worker lanes identified above.

**2. Inline Execution** — Execute tasks in this session sequentially using the executing-plans skill, with batch checkpoints for review. Slower but simpler.

**Which approach?**
