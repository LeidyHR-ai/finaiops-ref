# Codex Adversarial Validation — Second Opinion

**Fecha:** 2026-06-05
**Modelo:** Codex / GPT-5
**Rama:** `audit/adversarial-2026-06-05`
**Método:** validación adversarial sobre el master report producido por Claude (`docs/audits/2026-06-05-adversarial-master.md` + 5 pases).
**Nota operacional:** Codex no pudo guardar este reporte directamente; el workspace estaba en read-only sandbox. Este archivo fue escrito por Claude (sesión de auditoría) transcribiendo el output literal de Codex.

---

## Veredicto general

**Target:** working tree diff
**Verdict:** needs-attention

No-ship for cliente #2 is proportional, but not all 10 CRITICALs survive as CRITICAL.

---

## Validación de los 10 CRITICAL

| #   | Claim original (Claude)                  | Veredicto Codex                                                                                                                                                                                   |
| --- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `resolveTenantId()` env-only             | **CONFIRMED**                                                                                                                                                                                     |
| C2  | Fabric queries tenant-blind              | **CONFIRMED** for Fabric/app query layer                                                                                                                                                          |
| C3  | Chat AI exfiltration via run_focus_query | **CONFIRMED and CRITICAL** once Lakehouse is shared                                                                                                                                               |
| C4  | `/sign` trusts `body.tenantId`           | **CONFIRMED**                                                                                                                                                                                     |
| C5  | Blob path traversal / overwrite          | **CONFIRMED only as unvalidated cross-tenant blob prefix via C4**. Path-traversal/overwrite framing is **OVERSTATED** — Azure Blob virtual paths do not create filesystem traversal by themselves |
| C6  | Hardcoded sub-account map of TI724       | **CONFIRMED but HIGH, not CRITICAL**                                                                                                                                                              |
| C7  | Evolution formula 45% vs 82%             | **CONFIRMED and customer-visible** through EvolutionView                                                                                                                                          |
| C8  | Anomaly engine one-sided + no clamp      | **CONFIRMED including deployed ipynb**                                                                                                                                                            |
| C9  | DataFreshnessBadge is hardcoded string   | **CONFIRMED but HIGH/SLA-honesty issue, not CRITICAL**                                                                                                                                            |
| C10 | Deploy without auto-rollback             | **CONFIRMED but HIGH unless SLA/canary standard already mandatory**                                                                                                                               |

**Severity reranking (Codex):** C1-C4 and C7-C8 remain CRITICAL. C5 stays CRITICAL only when paired with C4. C6 / C9 / C10 become HIGH unless the release gate explicitly requires multi-tenant confidentiality/SLA rollback controls.

---

## Findings nuevos (Codex)

### [CRITICAL] Tenant boundary is not enforced at the session or Fabric query layer

**File:** `apps/web/src/lib/config/tenant.ts:13-15`
C1-C4 are confirmed as a single ship blocker: `resolveTenantId()` returns `process.env`/default only, `/sign` accepts `body.tenantId`, Fabric builders have no `tenant_id` predicate, and `sql-guard` only enforces SELECT/table/TOP. Codex found **no middleware file and no API allowlist/tenant helper mitigating this before handlers**. Impact is cross-tenant read/write as soon as a shared Lakehouse contains cliente #2 rows.

**Recommendation:** Add `tenant_id` to auth/allowlist state, derive tenant from session, reject body tenant mismatches, and enforce tenant predicates via parsed SQL or tenant-scoped Fabric views before onboarding another tenant.

### [HIGH] Admin server actions bypass allowlist revocation semantics

**File:** `apps/web/src/server/actions/allowed-users.ts:10-14`
Claude focused on `/api/*`, but **server actions are another mutation surface**. `requireAdmin()` only checks `AUTH_ADMIN_EMAILS` via `isAdminEmail()`; it does **not** call `isEmailAllowed()`, so an admin whose allowlist row is revoked but whose database session remains valid can still invite, revoke, and reactivate users through server actions.

**Recommendation:** Make `requireAdmin()` require both a valid session and current allowlist approval, or centralize session+allowlist+role checks for API routes and server actions.

### [HIGH] Evolution coverage bug is customer-visible, not corrected downstream

**File:** `apps/web/src/server/services/tag-quality-evolution.ts:104-119`
C7 is **CONFIRMED**. `computeCoberturaForBucket` divides every key by a bucket-wide denominator, while the spec requires per-key denominators. `EvolutionView` directly multiplies `point.cobertura` by 100 and renders it in the chart/KPIs, so the 45% vs ~82% class of discrepancy is visible to customers **without a later correction step**.

**Recommendation:** Compute each key as `costWithValue(k) / SUM(costTotal where tagKey=k or _untagged_)`, then average only non-null per-key ratios.

### [MEDIUM] Chat and LLM SQL tool accept unbounded user and SQL payloads

**File:** `apps/web/src/app/api/chat/route.ts:19-27`
The chat route only checks that `conversationId` and `userMessage` are present; `run_focus_query` then coerces arbitrary `input.sql` to a string and runs `guardSql` **without a length cap**. A large message or model/tool SQL string can be inserted into Postgres, sent to Anthropic, parsed by node-sql-parser, and possibly sent to Fabric, creating a realistic cost/CPU/memory **DoS path**.

**Recommendation:** Cap request body, `userMessage`, and tool SQL length; reject over-limit payloads before DB insert, Anthropic calls, and SQL parsing.

### [MEDIUM] propose_chart reports success even when persistence is structurally impossible

**File:** `apps/web/src/lib/anthropic/tools/propose-chart.ts:41-57`
`propose_chart` inserts `generatedCharts` with `messageId` hardcoded to `00000000-0000-0000-0000-000000000000`, while `generated_charts.message_id` references `messages.id`. The FK insert should fail unless that sentinel row exists, the catch **swallows it**, and the tool still returns `ready: true`. This **hides broken chart persistence in chat**.

**Recommendation:** Thread the real assistant message id into `ToolContext` before persisting charts, and return a degraded/error state when persistence fails.

### [MEDIUM] Master report inflates several severities and overclaims blob traversal

**File:** `docs/audits/2026-06-05-adversarial-master.md:19-35`
C5, C6, C9, and C10 need reranking. Blob `tenantId` validation is critical only because `/sign` trusts `body.tenantId`; Azure Blob virtual paths **do not create filesystem traversal by themselves**. The hardcoded sub-account map leaks/configures one tenant and should block cliente #2 as HIGH, not CRITICAL. `DataFreshnessBadge` and deploy rollback are serious SLA/ops gaps, but not CRITICAL absent an enterprise SLA requirement.

**Recommendation:** Rerank: C1-C4 and C7-C8 remain CRITICAL; C5 stays CRITICAL only when paired with C4; C6/C9/C10 become HIGH unless the release gate explicitly requires multi-tenant confidentiality/SLA rollback controls.

---

## Next steps (Codex)

1. Write the requested report file once the workspace allows writes; current sandbox is read-only. _(Resuelto: Claude transcribió a disco.)_
2. Prioritize tenant/session enforcement and C7 formula repair before any cliente #2 onboarding.
3. Add server-action auth tests alongside API-route auth tests.
