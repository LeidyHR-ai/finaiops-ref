# Pase 3 — Adversarial Review: Correctness — Spec vs Code

**Fecha:** 2026-06-05 · **Rama:** `audit/adversarial-2026-06-05` · **Agente:** general-purpose paralelo
**Scope:** Divergencias entre specs/docs y código, con foco en cálculos numéricos visibles al cliente. Out of scope: seguridad, resiliencia, tests.

---

## 1. "Spec says X / code does Y" table

| #   | Topic                              | Spec says (file:line)                                                                                                                                                                                                                      | Code does (file:line)                                                                                                                                                           |
| --- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | Cobertura denominator per key      | `cost_total(t,k) = SUM(billed_cost WHERE tag_key=k OR tag_key='_untagged_')` — **per-key**. `docs/superpowers/specs/2026-06-02-tag-quality-plan-2-8-evolution-design.md:43-44`                                                             | Single bucket-wide denominator `totalForBucket = SUM(costTotal) where tagKey ∈ keysToAverage ∪ '_untagged_'`. `apps/web/src/server/services/tag-quality-evolution.ts:104-114`   |
| 2   | `bucketsForRange` honors tenant TZ | Signature `bucketsForRange({granularity, range, today, tenantTz})`. `docs/superpowers/specs/2026-06-02-tag-quality-plan-2-8-evolution-design.md:171` and trap #4 line 276 ("`billing_month` y `charge_period_start` … no `getUTCMonth()`") | All math uses `Date.UTC`, `getUTCMonth`, `getUTCDay`. No `tenantTz` parameter. `apps/web/src/lib/tag-quality/period-buckets.ts:17-131`                                          |
| 3   | Untagged convention                | `tag_key='_untagged_'`, never `tag_value='_untagged_'`. `apps/web/src/lib/anthropic/prompts/schema.ts:46`                                                                                                                                  | Consistent in production code. ✓                                                                                                                                                |
| 4   | Two-sided z + clamp [-100, 100]    | `docs/sessions/2026-05-26-focus-pipeline-anomaly-fixes-prompt.md:57-89`, STATE.md:268-270 expected `MAX(ABS(z_score))=100`, `drops_flagged>0`                                                                                              | One-sided only: `is_anomaly = z_score > 3.0`. No clamp. `/Users/juanperez/TI724/numerario-focus/notebooks/build_03_build_daily_aggregates.py:100`                               |
| 5   | MoM uses tenant TZ                 | Default "current month MTD" derived from tenant TZ                                                                                                                                                                                         | Default OK via `firstOfMonth()` (line 152 → `firstOfMonthInTenantTz`). User-supplied dates floored with `getUTCMonth(f.from)`. `apps/web/src/lib/fabric/queries/spend.ts:91-92` |
| 6   | Coverage respects `Currency State` | `SUPPORTED_CURRENCIES = ['USD','COP','MXN','EUR']`. `apps/web/src/lib/filters/global.ts:13`                                                                                                                                                | Coverage queries do NOT filter by `billing_currency`. `apps/web/src/lib/fabric/queries/tag-coverage.ts:98-112` and `tag-coverage-evolution.ts:49-60`                            |
| 7   | "signed" contract                  | User used the word "signed"; schema actual enum = `'draft'                                                                                                                                                                                 | 'active'                                                                                                                                                                        | 'superseded'`. `apps/web/src/lib/postgres/schema/tag-quality.ts:76` | `getActiveContract` filters `status='active'`. No draft leak. ✓ `apps/web/src/server/services/tag-contract.ts:117` |
| 8   | ContractWarningBanner threshold    | No hardcoded drift % in spec                                                                                                                                                                                                               | Banner has NO drift threshold — only fires on `reason: 'no-values'`. `apps/web/src/components/tag-quality/contract-warning-banner.tsx:7-28` ✓                                   |

## 2. Worked numeric example for divergence #1 (Cobertura per-period in Evolución)

Period = mayo 2026, `keysToAverage = ['Environment','Application_Service']`. `monthly_spend_by_tag` rows for one sub:

| tag_key             | tag_value  | billed_cost |
| ------------------- | ---------- | ----------- |
| Environment         | "prod"     | 100         |
| Application_Service | "FinAiOps" | 80          |
| _untagged_          | ""         | 20          |

**Spec computation (per-key denominator):**

- `cost_total(Environment) = 100+20 = 120` → `cobertura_key = 100/120 = 83.3%`
- `cost_total(Application_Service) = 80+20 = 100` → `cobertura_key = 80/100 = 80.0%`
- `cobertura_contrato = (83.3+80.0)/2 = 81.7%`

**Current code (bucket-wide denominator):**

- `totalForBucket = 100+80+20 = 200`
- `cobertura(Environment) = 100/200 = 50.0%`
- `cobertura(Application_Service) = 80/200 = 40.0%`
- `cobertura_contrato = (50.0+40.0)/2 = 45.0%`

**Customer sees 45% when reality is 81.7% — a 36.7-pp absolute error.** The same key drill-down in `/coverage` (Plan 2.6 path via `tag-quality-metrics.ts`) correctly shows ~83%, so the new Evolución sub-tab will show a _lower_ number than the static pill above it, contradicting itself.

## 3. TZ-blind zones (UTC where tenant TZ is required)

| File:line                                                     | Problem                                                                                                                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/lib/tag-quality/period-buckets.ts:17-131`       | All bucket math (`monthsBack`, `startOfMonthUTC`, `startOfWeekMondayUTC`, `startOfYearUTC`, week cursor) uses UTC. Spec line 171 demanded `tenantTz` param. |
| `apps/web/src/server/services/tag-quality-evolution.ts:64-80` | `periodStartFor` rebuckets using `getUTCMonth`/`getUTCDay` — same defect, second copy.                                                                      |
| `apps/web/src/server/services/tag-quality-evolution.ts:203`   | `queryEndISO` for year derives next month via `today.getUTCMonth()+1`.                                                                                      |
| `apps/web/src/lib/fabric/queries/spend.ts:91-92`              | `buildMonthlyWhere` floors user-supplied `from/to` via UTC `firstOfMonth(d)`.                                                                               |
| `apps/web/src/lib/util/sql-dates.ts:151-154`                  | `firstOfMonth(d)` overload uses UTC when arg supplied — only the no-arg path is tenant-TZ-aware.                                                            |

**Concrete TZ week-bucket failure:** A query firing 2026-06-07 23:30 Bogotá (=2026-06-08 04:30 UTC, a Monday in UTC). `bucketsForRange` reads `today.getUTCDay()=1` (Mon) → week bucket starts 2026-06-08. The Bogotá user reading "esta semana" expects the bucket starting Monday 2026-06-01 (since their calendar still reads Sunday). Result: ~24 h of recent spend gets attributed to the _next_ week, dropping the current-week coverage bar artificially and rendering the next week as a partial point.

## 4. Hypothesis verdicts

1. Cobertura — `tag-quality-evolution.ts`: **CONFIRMED** divergence (81.7% spec vs 45% code in example above). `tag-quality-metrics.ts`: **REFUTED** for the aggregate path (silver-based `cost_total = SUM(BilledCost)` mathematically equals spec since silver isn't decomposed). `tag-coverage.ts` `buildSingleKeyCoverageQuery`: **REFUTED** (line 154 filters `tag_key IN (X, '_untagged_')` exactly as spec).
2. Timezone Bogotá: **CONFIRMED**. `period-buckets.ts` is fully UTC despite spec line 171 contract.
3. MoM: **PARTIALLY_TRUE**. Default view tenant-TZ-aware via `firstOfMonth()` / `endOfYesterdayInTenantTz()`. User-supplied ranges floored to month using UTC `getUTCMonth(f.from)` — wrong on month-boundary days for Bogotá.
4. Z-score: **CONFIRMED**. `build_03_build_daily_aggregates.py:100` still `col("z_score") > 3.0`, no clamp. STATE.md:269-270 documents the deploy never materialized. UI `severityFromZ` uses `Math.abs` so it would correctly classify negative drops if any made it through `is_anomaly=1` — but the pipeline never sets `is_anomaly=1` for drops.
5. Currency: **CONFIRMED**. `buildTagCoverageQuery`, `buildSingleKeyCoverageQuery`, `buildMonthlyTagSpendQuery`, `buildDailyTagSpendQuery` all omit `billing_currency` filter despite `filters.cur` flowing through pages. Coverage sums dollars + pesos when both exist.
6. `_untagged_` convention: **REFUTED** as a bug (correctly applied everywhere checked).
7. `getActiveContract` draft leak: **REFUTED**. Filters `status='active'`. Draft state exists in the type but never reaches reads.
8. Coverage drift threshold: **REFUTED** — no hardcoded threshold exists. Banner only fires on the explicit `no-values` warning emitted by the metrics service.

## 5. Additional issues found

**A. Aggregate-vs-evolution number contradiction on the same screen (customer-visible).** `/tag-quality/coverage` shows ~83% (Plan 2.6 path) when no Evolución tab; switching to Evolución sub-tab the same key, same period drops to ~45% due to issue #1. Fix: change `computeCoberturaForBucket` (`tag-quality-evolution.ts:104-119`) so each key's denominator is `SUM(costTotal) where tagKey === k OR tagKey === '_untagged_'`, not bucket-wide.

**B. `coberturaRatios.push(0)` when `total === 0` (`tag-quality-metrics.ts:91, 117, 172`) instead of skipping/null.** Spec Plan 2.8 edge case "Período sin denominador (sub no tuvo gasto)" → "Gap (no se renderiza el punto)". Current code averages a literal 0% into the contract average, dragging the headline coverage number down whenever a sub had no spend in the period. Customer impact: a sub that gets paused mid-month will silently halve the contract cobertura pill. Fix: treat `total === 0` as `null` and skip in the average.

**C. Cross-currency aggregation in coverage queries.** TI724 today is USD-only so the bug is dormant, but as soon as a multi-currency tenant is onboarded `cost_total` will be USD+pesos+euros added as if they were the same unit. Coverage % is unitless and survives the math, but `bySub.costMonth`, `byKey.costMonth`, and `costNoPresent` (presented in $ to the user — e.g. `QuickWinsTable`) become nonsense. Fix: add `AND billing_currency = @currency` to `buildTagCoverageQuery:106`, `buildSingleKeyCoverageQuery:155`, and the evolution builders, threaded from `filters.cur`.

\*\*D. `severity` thresholds (`high>=4`, `medium>=3`) at `anomalies.ts:46-48` interact badly with un-clamped z (`MAX(ABS(z))=236,419,423,503,525` per STATE.md:193). Everything that crosses the trivial cutoff lights HIGH, and ordering by `ABS(z_score)` was already patched to `$impact DESC` (commit `2cb9daf`) — but the pipeline regression means the customer's "Score de desvío" pill counts inflated events and silently zero cost drops.

## 6. Bottom line

What FinAiOps shows a customer today that is WRONG:

- **Evolución de cobertura**: every coverage number in the new Evolution sub-tab is systematically _lower_ than reality (example: ~45% shown vs ~82% true). Same screen, contradicting itself with the Explorer pill.
- **Anomalías**: zero cost-drop events are reported; "Score de desvío" buckets are noise because z-scores reach 10^14 (no clamp, one-sided detection only).
- **Cobertura week boundaries**: late-Sunday Bogotá queries put today's spend into next week's bucket.
- Coverage queries silently sum across currencies — fine today (USD-only), dormant time bomb for any non-USD tenant.
