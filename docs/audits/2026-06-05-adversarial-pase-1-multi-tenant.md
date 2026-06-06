# Pase 1 — Adversarial Review: Multi-Tenant Isolation + Auth Boundary

**Fecha:** 2026-06-05 · **Rama:** `audit/adversarial-2026-06-05` · **Agente:** general-purpose paralelo
**Scope:** seguridad multi-tenant + boundary de autenticación. Out of scope: SQL injection mechanics, correctitud numérica, resiliencia, tests.

---

# FinAiOps Multi-Tenant Adversarial Review

## Hypothesis Verdicts

### H1. `EvolutionParams.tenantId` accepted but unused — systemic in Fabric queries?

**CONFIRMED — and worse than stated.** The pattern isn't just "accepted-then-ignored": the Fabric query layer has **no concept of tenant at all**.

- `apps/web/src/server/services/tag-quality-evolution.ts:18` declares `tenantId: string` in `EvolutionParams`. Body of `getCoverageEvolution` (lines 160-266) never reads `params.tenantId`. `queryArgs` (lines 208-213) omits it.
- `apps/web/src/lib/fabric/queries/tag-coverage-evolution.ts:15-20` (`TagSpendEvolutionArgs`) — no `tenantId` field. Generated SQL (lines 49-60) has no `tenant_id` predicate. Same for `tag-coverage.ts:26-33,98-113`, `tag-quick-wins.ts:18-53`, `tag-json.ts` (whole file), `tags.ts:14-20,59-96,98-139,141-155,172-197`, `dimensions.ts` (whole file), `spend.ts:24-30,54-101`, `anomalies.ts:33-40,73-219`, `server/services/trends.ts:126-237`, `server/services/explorer.ts` (all build functions), `server/services/explorer-dimensions.ts:18-67`.
- The Fabric tables themselves (`silver_focus_cost`, `daily_spend_fact`, `monthly_spend_*`, `daily_anomaly_baseline`, `dim_sub_account`) are queried without any `WHERE tenant_id = …`. Grep for `tenant_id|TenantId` across all Fabric query files returns **zero hits**.
- A single shared Lakehouse (`database: 'lh_focus_data'`, `apps/web/src/lib/fabric/pool.ts:11`) with one service principal serves every tenant.

**Severity: CRITICAL.** Once tenant B's data lands in the Lakehouse, every dashboard query, anomaly listing, trend chart, explorer export, dimension dropdown, and Chat tool returns the union of both tenants' rows.

### H2. `resolveTenantId()` — request-trusting routes?

**CONFIRMED (one route fully exploitable, another half-exploitable).**

- `apps/web/src/lib/config/tenant.ts:13-15`: `resolveTenantId()` reads only `process.env.TENANT_ID` — never inspects the session, request, header, host or subdomain. In a multi-tenant deploy, every concurrent user gets the same hardcoded tenant.
- `apps/web/src/app/api/tag-contract/sign/route.ts:66`: `tenantId: body.tenantId ?? resolveTenantId()`. **The route trusts an attacker-supplied `tenantId` in the JSON body without cross-checking the NextAuth session.** A logged-in user from tenant A can POST `{"tenantId":"CLIENTE_B", "keys":[…]}` and (a) silently insert a `tagContracts` row under CLIENTE_B, (b) mark CLIENTE_B's previous active contract as `superseded` (`server/services/tag-contract.ts:32-36`), (c) upload `CLIENTE_B/contract_v<N>.md` to the shared Blob container (next finding).
- `apps/web/src/app/api/tag-contract/sub-override/route.ts:40` uses `resolveTenantId()` directly (doesn't trust body) — but since `resolveTenantId()` is a global env var, it can only ever overlay the env-configured tenant; in a multi-tenant deploy it's wrong by construction.
- Routes calling `auth()` but **never** `resolveTenantId()` and **never** any tenant predicate: `apps/web/src/app/api/chat/route.ts`, `apps/web/src/app/api/explorer/export/route.ts`, `apps/web/src/app/api/explorer/dimensions/[column]/route.ts`, `apps/web/src/app/api/dimensions/subs/route.ts`, `apps/web/src/app/api/tag-contract/detected-tags/route.ts`. All return cross-tenant data once the Lakehouse is shared.

### H3. `uploadContractMd()` path traversal / cross-tenant write?

**CONFIRMED — no path validation, Managed Identity is broader than the path.**

`apps/web/src/lib/azure/blob.ts:34-50`: `path = ${tenantId}/contract_v${version}.md`. The `tenantId` is the unsanitized string from `signContract → createContract` (which got it from the request body via H2). There is:

- No regex validation on `tenantId` shape. Inputs like `../other-tenant`, `tenantA/../tenantB`, or `tenantA%2F..%2FtenantB` would resolve as blob keys with embedded `/` segments. Azure Blob doesn't reject `..` (it's a virtual path, not a filesystem), but the client can produce arbitrary key names — including overwriting any other tenant's `contract_v<N>.md`.
- The Managed Identity holds `Storage Blob Data Contributor` on the **whole storage account** (per the doc comment at line 8-11), which authorizes read/write on every container and every prefix. There is no per-tenant SAS, no per-tenant container, no path-restricted RBAC. The promise that "tenant A can't write to tenant B's path" rests entirely on the app code, and the app code performs no validation.
- `containerClient.upload(content, buffer.length)` (line 47) uses block-blob default behavior: **silent overwrite if the blob exists**. Tenant A can clobber tenant B's signed-contract markdown.

**Severity: CRITICAL.**

### H4. Allowlist on every dashboard route / tenant inference from email?

**PARTIALLY_TRUE.**

- `apps/web/src/app/(dashboard)/layout.tsx:16` re-validates `isEmailAllowed` on every dashboard page render. Good for the HTML rendering path.
- **No API route re-validates the allowlist.** Grep `apps/web/src/app/api` for `isEmailAllowed` → zero hits. A user whose access has been revoked via `/admin/users` still has a database-strategy NextAuth session valid for up to 7 days (`config.ts:27` `maxAge: 7*24*60*60`), and that session passes `auth()` checks in every API route. So a revoked attacker can still call `/api/chat`, `/api/tag-contract/sign`, `/api/explorer/export`, etc. for up to a week.
- Tenant is **not** inferred from email anywhere — but that's because there is **no tenant resolution at all** beyond an env var (H2). There is no `users.tenantId`, no `allowed_users.tenantId`, no mapping table. `apps/web/src/lib/postgres/schema/users.ts:4-18` and `…/allowed-users.ts:3-12` confirm neither table has a tenant column. The admin invite form at `app/(dashboard)/admin/users/page.tsx` doesn't even ask for one. So once Cliente #2 onboards, every allowed email from either tenant can sign in and see the shared dashboards equally.

### H5. Postgres contract tables — FK / read filter by tenant?

**PARTIALLY_TRUE.**

- `apps/web/src/lib/postgres/schema/tag-quality.ts:66-84` — `tagContracts` has `tenantId text` (line 72) and a `(tenantId, version)` unique constraint (line 82). Writes/reads in `server/services/tag-contract.ts:25,35,42,117` filter by tenantId.
- `tagContractKeys` (line 86), `tagContractValues` (line 103), `tagContractSubOverrides` (line 114) have **no `tenantId` column**. They depend on `contractId` FK chains to inherit isolation. That works for reads via `getActiveContract` (`tag-contract.ts:111-162`) which start from `tagContracts` filtered by tenantId, BUT:
  - The integrity is only as strong as the writer that supplied `tenantId`. Because the sign route blindly accepts `body.tenantId` (H2), an attacker writes a contract for tenant B and the FK chain happily isolates that fraudulent contract under tenant B.
  - Other Postgres tables that should be tenant-scoped have **no tenantId column at all**: `consistency_findings` (line 15), `tag_quality_runs` (line 40), `dashboards` (`schema/dashboards.ts:5`), `dashboard_charts` (line 22), `conversations` (`schema/chat.ts:6`), `messages` (line 22), `generated_charts` (line 35), `saved_filters` (`schema/filters.ts:5`), `audit_log` (`schema/audit.ts:5`), `users`, `allowed_users`, `accounts`/`sessions`/`verificationTokens` (Auth.js).
- `tagValidationRules` has a `tenantId` (line 56) but is currently unused by any service (no grep hits in `apps/web/src/server/services` or `lib/tag-quality` for `tagValidationRules`).

### H6. SQL-guard prevents cross-tenant queries?

**REFUTED.** `apps/web/src/lib/sql-guard/index.ts:51-108` checks: (a) forbidden keywords (lines 33-40, anti-RCE), (b) `SELECT`-only statements (line 70), (c) tables in whitelist (lines 73-79), (d) `TOP`/`LIMIT` cap (lines 83-105). **Zero references to tenant filtering, tenant predicates, or any kind of row-level enforcement.** A query like `SELECT * FROM silver_focus_cost` passes the guard (table is whitelisted at line 4) and runs against the whole shared Lakehouse. With Hypothesis H1 confirmed, the guard is the last line of defense and it doesn't defend.

This is acutely dangerous on the chat route (`apps/web/src/lib/anthropic/tools/run-focus-query.ts:23-63`) — the LLM generates SQL from natural-language user prompts and the only check before execution is `guardSql`. User from tenant A typing "show me every tag value used across all customers" gets exactly that.

---

## API Inventory

| Route                                                    | Auth check       | Allowlist re-check     | Tenant boundary                                                 | Verdict                                    |
| -------------------------------------------------------- | ---------------- | ---------------------- | --------------------------------------------------------------- | ------------------------------------------ |
| `GET /api/health`                                        | none             | none                   | n/a (no data)                                                   | OK (intended unauth)                       |
| `GET/POST /api/auth/[...nextauth]`                       | NextAuth handler | inside signIn callback | none                                                            | OK                                         |
| `POST /api/chat` (`route.ts:13-15`)                      | `auth()`         | no                     | **no — runs arbitrary LLM-generated SQL via `run_focus_query`** | CRITICAL                                   |
| `GET /api/explorer/export` (`route.ts:22`)               | `auth()`         | no                     | **no Fabric query is tenant-filtered**                          | CRITICAL                                   |
| `GET /api/explorer/dimensions/[column]` (`route.ts:12`)  | `auth()`         | no                     | **no**                                                          | CRITICAL                                   |
| `GET /api/dimensions/subs` (`route.ts:8`)                | `auth()`         | no                     | none (returns hardcoded sub-account map for TI724)              | HIGH                                       |
| `GET /api/tag-contract/detected-tags` (`route.ts:18`)    | `auth()`         | no                     | **no — queries `monthly_spend_by_tag` un-filtered**             | CRITICAL                                   |
| `POST /api/tag-contract/sign` (`route.ts:21,66`)         | `auth()`         | no                     | **trusts `body.tenantId`**                                      | CRITICAL                                   |
| `POST /api/tag-contract/sub-override` (`route.ts:22,40`) | `auth()`         | no                     | uses env-var `resolveTenantId()`                                | HIGH (wrong tenant for any non-TI724 user) |

## Fabric Queries Accepting `tenantId` But Not Using It

Strictly only one signature actually declares `tenantId` and ignores it:

1. `apps/web/src/server/services/tag-quality-evolution.ts:18` — `EvolutionParams.tenantId` is read nowhere in the function body (lines 160-266). Caller: `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx:166`.

The other Fabric query files (`tag-coverage.ts`, `tag-json.ts`, `tag-quick-wins.ts`, `spend.ts`, `trends.ts`, `anomalies.ts`, `tags.ts`, `dimensions.ts`, `tag-coverage-evolution.ts`) do not even accept a `tenantId` parameter, which is arguably worse: callers can't pass tenant context even if they wanted to. There is no API surface for tenant isolation in the Fabric layer.

---

## Additional Issues (beyond H1-H6)

### A1. Chat tool `run_focus_query` is a cross-tenant data exfiltration primitive — CRITICAL

`apps/web/src/lib/anthropic/tools/run-focus-query.ts:23-63`. The LLM, steered by user prompts, can issue any `SELECT` against any whitelisted Fabric table. With a shared Lakehouse and no tenant predicate injection, prompts like _"list every distinct value of tag `cliente` and the cost per value"_ dump every tenant's data. The `audit_log` insert (lines 33-47) records the activity post-hoc but does not prevent it, and the audit row has no `tenantId` either (schema confirmed: `audit.ts:5-16`).
**Fix:** the guard must inject `WHERE tenant_id = <session.tenantId>` into every parsed AST, or the underlying tables must be replaced with per-tenant views the service principal can only see scoped, or each tenant must have its own Lakehouse / pool / service principal. Until then, disable the tool for non-admin users in a multi-tenant deploy.

### A2. NextAuth session revocation lag is 7 days for API routes — HIGH

`apps/web/src/lib/auth/config.ts:27` (`maxAge: 7*24*60*60`) + `apps/web/src/lib/auth/allowlist.ts` is only consulted by the `signIn` callback (`config.ts:30-32`) and the dashboard layout (`layout.tsx:16`). Every `/api/*` route checks `session?.user` and stops there. A revoked attacker keeps API access for up to a week. Comment at `layout.tsx:13-15` even articulates this concern for the page-rendering path but the fix wasn't propagated.
**Fix:** centralize auth gating in a server helper that calls `await isEmailAllowed(session.user.email!)` and use it from every API route (or convert to middleware).

### A3. `sub-account-map.ts` hardcodes one tenant's Azure subscription IDs — HIGH

`apps/web/src/lib/fabric/sub-account-map.ts:10-19` lists TI724's seven subscriptions by Azure resource-path. `listKnownSubAccounts()` is served by `GET /api/dimensions/subs` to populate sub-account dropdowns. Once Cliente #2 onboards, **their users see TI724's subscription names** in dropdowns, which leaks the inventory of TI724's Azure environment to an outside customer (and vice-versa). The module comment at line 6 acknowledges Fase 1 multi-tenant requires this to become a `tenants` table — that migration has not happened.
**Fix:** add `tenants` and `sub_accounts` Postgres tables keyed by `tenantId`; resolve at runtime from session.

### A4. Blob `tenantId` is unvalidated and overwrite is silent — CRITICAL

`apps/web/src/lib/azure/blob.ts:43`: `${tenantId}/contract_v${version}.md`. `tenantId` arrives from `body.tenantId` via H2. There is no regex such as `/^[A-Z0-9_-]{1,32}$/` to constrain shape. Path components like `..`, leading slashes, percent-encoded slashes, or unicode collisions can be embedded. Even without traversal, an attacker who knows the victim's tenantId (it's not a secret — it's in the route response, in user-visible UI, and in the storage account name) can overwrite the victim's signed Markdown by re-signing with the victim's `tenantId` and `version` (`signContract → createContract` computes `nextVersion = max+1`, so overlap risk is low for the same version, but `blobClient.upload` overwrites the same key without a precondition such as If-None-Match).
**Fix:** validate `tenantId` against a strict allow-list/regex; switch to `uploadWithConditions({ conditions: { ifNoneMatch: '*' } })` so re-uploads fail loudly; consider per-tenant containers with per-tenant Managed Identity scoping.

### A5. `addSubOverride` race in `signContract` transaction model — MEDIUM

`tag-contract.ts:18-103` runs sign inside `db.transaction`, but the Blob upload (line 212) is **outside the transaction**. If `uploadContractMd` fails, the Postgres state already has a new active contract row and the previous one is `superseded`. Recovery requires manual DB surgery. For multi-tenant this means a partial failure during Cliente #2 sign-up leaves their previous contract `superseded` with no markdown — quality metrics will silently use the new contract; the old contract is gone.
**Fix:** upload-then-commit (upload to a staging key, only insert/commit on success), or saga with explicit compensating delete.

### A6. SQL guard accepts the keyword check via simple `lower().includes()` — MEDIUM

`sql-guard/index.ts:53-54` matches `'exec '` (with trailing space) and `'execute '`. A query like `SELECT 1 -- exec\nFROM silver_focus_cost\nEXEC('drop ...')` defeats the substring test only after the AST parse — fortunately, the AST parser rejects non-SELECT (line 70). But the comment-stripping is done by `node-sql-parser`; if the parser ever differs from the live T-SQL semantics on Fabric (it routinely does for vendor-specific features), the keyword grep is the only fallback and is brittle. Flagging because cross-tenant `xp_cmdshell`-style attacks could in theory let an attacker drop tenant B's data even via the guarded path.

---

## Bottom Line

**Cliente #2 is NOT safe to onboard today.** The "multi-tenant infrastructure landing" is cosmetic: `resolveTenantId()` returns a global env var, the `users`/`allowed_users` tables don't track tenant, every Fabric query is tenant-blind, the SQL guard has no tenant concept, the Chat LLM can issue arbitrary SELECT against the shared Lakehouse, and `/api/tag-contract/sign` trusts an attacker-supplied tenantId that flows straight into both Postgres writes and Blob path construction.

**Minimum to fix before onboarding:** (1) add `tenantId` to `users` + `allowed_users` and resolve it from the session, not env; (2) replace `resolveTenantId()` callers with `getSessionTenantId(session)`; (3) reject `body.tenantId !== session.tenantId` on `/api/tag-contract/sign` and validate shape; (4) inject a tenant predicate at the SQL-guard or query layer (per-tenant view or mandatory WHERE), and disable `run_focus_query` until that lands; (5) re-check `isEmailAllowed` in every `/api/*` route; (6) per-tenant Blob container or path-scoped SAS instead of account-wide Managed Identity.
