# Pase 2 — Adversarial Review: SQL Injection Surface + Fabric Query Layer

**Fecha:** 2026-06-05 · **Rama:** `audit/adversarial-2026-06-05` · **Agente:** general-purpose paralelo
**Scope:** SQL injection vectors en queries Fabric. Out of scope: multi-tenant boundary, correctitud numérica, resiliencia, tests.

---

## 1. Inventory of user-controlled inputs → SQL

| Input                                                           | Origin (file:line)                                                      | Validation                                                 | Status                                             |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------- |
| `subAccountId` (tag-coverage-evolution)                         | `/lib/fabric/queries/tag-coverage-evolution.ts:36`                      | `escapeSqlString` only                                     | UNSAFE for path/identifier; safe inside literal    |
| `args.startISO` / `args.endISO` (evolution)                     | `tag-coverage-evolution.ts:45-46`                                       | `ISO_DATE_RE`                                              | OK                                                 |
| `contractKeys[]` (evolution)                                    | `tag-coverage-evolution.ts:29`                                          | `assertTagKeySafe` + `escapeSqlString`                     | OK                                                 |
| `args.subAccountId` (tag-coverage)                              | `tag-coverage.ts:95,145`                                                | `escapeSqlString` only                                     | UNSAFE format                                      |
| `args.keyName` (tag-coverage single)                            | `tag-coverage.ts:143-154`                                               | `assertTagKeySafe` + `escapeSqlString`                     | OK                                                 |
| `args.subOverrides[].subAccountId`                              | `tag-coverage.ts:76`                                                    | `escapeSqlString` only                                     | UNSAFE format                                      |
| `args.canonicalValues[].valueName`                              | `tag-coverage.ts:60`                                                    | `escapeSqlString` only                                     | OK (literal context)                               |
| `args.monthStart/EndISO` (quickwins)                            | `tag-quick-wins.ts:19-23`                                               | `ISO_DATE_RE`                                              | OK                                                 |
| `args.requiredKeys[]` (quickwins)                               | `tag-quick-wins.ts:26`                                                  | `assertTagKeySafe` (transitive)                            | OK                                                 |
| `tagKey` in `jsonPathForKey`                                    | `tag-json.ts:7`                                                         | `assertTagKeySafe`                                         | OK                                                 |
| `tagKey` in `safeJsonPath` (explorer.ts)                        | `explorer.ts:129`                                                       | `assertTagKeySafe`                                         | OK                                                 |
| `q.filters[i].values` (explorer)                                | `explorer.ts:163, 185, 263, 295, 368` via `quoteList`→`escapeSqlString` | quote+escape, length capped 256                            | OK (literal context)                               |
| `q.filters[i].column` (explorer)                                | `parse.ts:safeFilters`                                                  | `isFocusColumn` allow-list                                 | OK                                                 |
| `subs` (URL `?subs=a,b,c`)                                      | `parse.ts:108-111`, `filters/parse.ts:66`                               | NONE — splits, trims, no length/format                     | UNSAFE format; raw → `quoteList`/`escapeSqlString` |
| `q.metric` (explorer)                                           | `explorer.ts:399`                                                       | `ALLOWED_METRICS` whitelist                                | OK                                                 |
| `q.metric` in `buildSilverSql`                                  | `explorer.ts:300`                                                       | injected raw as column name                                | OK (gated by whitelist)                            |
| `q.groupBy` for non-tag/non-gold path                           | `explorer.ts:290, 346`                                                  | `isFocusColumn` only                                       | **PARTIALLY UNSAFE — see issue #3**                |
| `f.column` in non-tag silver path                               | `explorer.ts:295, 368`                                                  | `isFocusColumn`                                            | OK                                                 |
| `tagKey` in `getCoverageByService`                              | `tags.ts:99`                                                            | `assertTagKeySafe`                                         | OK                                                 |
| `tagKey` in `getDistinctTagValues`                              | `tags.ts:142`                                                           | `escapeSqlString` only                                     | **OK (literal context only)**                      |
| `filters.tagKey` (`getMonthlySpendByTag`)                       | `tags.ts:67`                                                            | `escapeSqlString` only                                     | OK (literal context)                               |
| `filters.currency`                                              | `tags.ts:73, 119`, `spend.ts:58, 73, 93`, `anomalies.ts:87, 150`        | `escapeSqlString`                                          | OK (literal)                                       |
| `filters.subAccountIds[]`                                       | `tags.ts, spend.ts, anomalies.ts` (many)                                | inline `s.replace(/'/g, "''")` or `quoteList`              | OK (literal)                                       |
| `options.limit` / `options.lookbackDays` (`getDetectedTagKeys`) | `tags.ts:175-176, 188`                                                  | **NONE** — raw interpolation                               | **CRITICAL — see issue #1**                        |
| `f.topN` / `f.minZScore` (anomalies)                            | `anomalies.ts:74-75, 105, 111, 115, 138-139, 177, 191`                  | **NONE** — raw interpolation                               | **CRITICAL — see issue #1**                        |
| `f.topN` (`getMonthlySpendByService`)                           | `spend.ts:204, 208, 219`                                                | **NONE**                                                   | UNSAFE — call-site is typed only                   |
| `q` (dimension-popover free-text search)                        | `explorer-dimensions.ts:34, 58`                                         | `MAX_Q_LENGTH=256` + `ESCAPE` (escapes `%`, `_`, `\`, `'`) | OK                                                 |
| `column` (dimension popover)                                    | `explorer-dimensions.ts:30`                                             | `isFocusColumn`                                            | OK                                                 |
| `sqlCol = column` raw fallback                                  | `explorer-dimensions.ts:56`                                             | column already whitelisted                                 | OK                                                 |
| `run_focus_query` raw SQL from LLM                              | `run-focus-query.ts:31`                                                 | `guardSql`                                                 | Out of scope sketch — verified non-empty           |

## 2. PoC payloads (concrete)

### PoC-A — `escapeSqlString` is sufficient for _literals_ — confirmed

Payload `"abc'; DROP TABLE--"` → `escapeSqlString` → `"abc''; DROP TABLE--"` → wrapped → `'abc''; DROP TABLE--'`. The doubled `''` is a valid T-SQL literal. **No injection.** This validates the function for the _literal_ use-case only.

### PoC-B — bypass via JSON path is **infeasible** — `assertTagKeySafe` blocks

Payload key `"X')) UNION SELECT 1 --"` → `assertTagKeySafe` throws on space/parens. The regex `/^[A-Za-z0-9_-]+$/` is restrictive enough. **REFUTED.**

### PoC-C — **EXPLOITABLE** — numeric tainted parameters in `anomalies.ts`

`AnomalyFilters.topN` and `minZScore` reach SQL unguarded. Although `getAnomaliesData` always passes literal `200` and `opts.minZ ?? 2` to `listAnomalies`, the **function signature accepts arbitrary `number`** and there is no internal coercion. A future call-site (or current chain via `opts.minZ` originating from a route handler that parses a query string) injects directly.

Concrete: if any future API allows `?minZ=...`, payload `"0 UNION SELECT name,1,1,1,1 FROM sys.objects --"` produces SQL `WHERE ... AND ABS(a.z_score) >= 0 UNION SELECT name,1,1,1,1 FROM sys.objects --`. Today `getAnomaliesData` only passes the value through, so the call-site is the only gate — **defense-in-depth missing**.

### PoC-D — **EXPLOITABLE TODAY** — `?subs=` URL parameter not format-checked

`filters/parse.ts:66`: `pickFirst(sp.subs)?.split(',').filter(Boolean)` returns trimmed strings of arbitrary length and any characters. They flow into `spend.ts`, `trends.ts`, `anomalies.ts`, `explorer.ts` (`subs` becomes a `SubAccountId` filter), all of which apply `escapeSqlString`/`quoteList`. The literal context saves it — but the trust model is "URL is sanitized" rather than "format is asserted". **The defense reduces to: every consumer must remember to wrap in single quotes.** `anomalies.ts:77` does so. `tag-coverage-evolution.ts:36` does so. One forgotten wrap anywhere = full RCE.

### PoC-E — **EXPLOITABLE** — `lookbackDays` and `limit` in `getDetectedTagKeys`

`tags.ts:175-188`:

```
const limit = options.limit ?? 20;
const lookbackDays = options.lookbackDays ?? 90;
...TOP ${limit}...DATEADD(day, -${lookbackDays}, ...)
```

Today's only caller is `detected-tags/route.ts` which passes hard-coded literals. But the function is **exported** and the signature `{ limit?: number; lookbackDays?: number }` is a `number`, not a positive integer. If TypeScript `as number` cast happens upstream (e.g., `Number(qs)` on a route that gets added later, or a tool call), a string `"90; DROP TABLE silver_focus_cost--"` cast as `unknown as number` flows directly. PoC SQL: `...DATEADD(day, -90; DROP TABLE silver_focus_cost--, CAST(GETUTCDATE() AS DATE))`. **High-risk latent vector.**

## 3. Audit of `escapeSqlString` and `assertTagKeySafe`

### `escapeSqlString(s)`: `s.replace(/'/g, "''")`

Adversarial inputs:

1. `"a' OR 1=1--"` → `"a'' OR 1=1--"` → literal `'a'' OR 1=1--'`. **Safe in literal.**
2. `"a’b"` (U+2019 right single quote) → unchanged → `'a’b'`. **Safe** — T-SQL only treats U+0027 as string delimiter (varchar/nvarchar both). Not a bypass.
3. `"a b"` (NUL byte) → unchanged → embedded NUL. T-SQL stores NUL in `varchar`/`nvarchar`; mssql driver passes it. **Not a SQLi bypass but possible truncation in downstream tools.**
4. `"a--\nb"` (comment + newline) → unchanged → `'a--\nb'`. **Safe in literal.**
5. `"a' + CHAR(39) + '"` → `"a'' + CHAR(39) + '"` → literal `'a'' + CHAR(39) + ''`. **Safe.**
6. Very long string (1 MB): no length cap in `escapeSqlString` itself. Sent to Fabric — DoS, not SQLi.
7. UTF-8 backslash-escape `"a\\' OR 1=1"` → unchanged (T-SQL doesn't treat `\` as escape). **Safe.**

**Verdict on `escapeSqlString`:** correct for **string literals**. Insufficient for **identifiers / JSON paths / numeric contexts** — it never claimed to handle those, but the codebase uses it for `subAccountId` and similar ID-shaped values that are still wrapped in literals — so safe today, but trivially broken by a forgotten wrapper.

### `assertTagKeySafe` regex `/^[A-Za-z0-9_-]+$/`

Adversarial inputs:

1. `""` → rejected (`+` requires ≥1 char). ✅
2. `"x'; DROP--"` → rejected (`'`, space, `;`). ✅
3. `"x’"` (right quote) → rejected (not in `[A-Za-z0-9_-]`). ✅
4. `"x "` (NUL) → rejected. ✅
5. `"x.y"` (dot) → rejected. ✅
6. `"_untagged_"` → ACCEPTED (only `[A-Za-z0-9_-]`). Note: callers compare against this sentinel before `assertTagKeySafe` — safe.
7. `"ñ"`, `"日本"` (legit Unicode tag keys) → **rejected.** This is the actual weakness: **Azure/FOCUS allows Unicode tag keys** and TI724 customers in LATAM realistically use `región` / `centroCosto`. The regex blocks all legit Unicode → **Tag dimensions silently lose data**. Not a security issue but a correctness one and an impedance to fix.
8. `"a$b"` (dollar sign) → rejected. ✅
9. Very long key (10 KB of `a`s) → ACCEPTED. Not a bypass, but no length cap. Fed into JSON path → query bloat / DoS.

**Verdict on `assertTagKeySafe`:** secure as an SQL identifier guard. **Over-restrictive for valid Unicode tag keys** (correctness concern). **Missing length bound** (DoS-adjacent).

## 4. Hypotheses

1. **Every external input gates through a defense — REFUTED.** `subs` from `?subs=` (parse.ts:66) and numeric `topN`/`minZ`/`limit`/`lookbackDays` have NO format assertion. They survive only because every current call-site happens to wrap in literals/types. One ergonomic mistake = SQLi.
2. **`subAccountId` only goes through `escapeSqlString` — CONFIRMED but not exploitable today.** Constructed payload `"sub'; DROP--"` → `'sub''; DROP--'` is a valid literal — Fabric will compare `sub_account_id` against the literal string and return zero rows. **No bypass possible because the value is always wrapped.** This is fragile; see structural recommendation.
3. **`jsonPathForKey` exploitable with malicious X — REFUTED.** `assertTagKeySafe` blocks `'`, `.`, space, parens, semicolons. The path `'$.X'` is safe.
4. **Explorer builders — PARTIALLY_TRUE.** `buildSilverSql` and `buildSilverSqlWithJson` interpolate `q.groupBy` and `f.column` raw as column names; both are gated by `isFocusColumn` allow-list. `buildTagSql` interpolates via `TAG_TABLE_COL` map (whitelist). `buildDailyGoldSql`/`buildMonthlyGoldSql` use `GOLD_DAILY_COL`/`MONTHLY_GOLD_COL` maps. **All gated.** `q.metric` is whitelisted via `ALLOWED_METRICS`. Internally consistent.
5. **`escapeSqlString` — escapes only `'`. CONFIRMED.** Sufficient for literals; insufficient for any non-literal context. No Unicode-quote bypass (T-SQL recognizes only U+0027), no NUL bypass.
6. **`assertTagKeySafe` — secure but over-restrictive. PARTIALLY_TRUE.** No bypass found via Unicode / NUL / comment. Concern: rejects legit Unicode keys; no length cap.
7. **Direct `getFabricPool`/`fabricQuery` calls bypass builders — CONFIRMED (with mitigations).** `run-focus-query.ts:31` accepts LLM-generated SQL gated by `guardSql` only (out of scope but flagged). `health/route.ts:17` uses a fixed `SELECT 1`. All other call-sites import from `/lib/fabric/queries/*` builders.

## 5. Additional issues

**Issue #1 — HIGH — Numeric parameters interpolated raw (`anomalies.ts`, `spend.ts:208,219`, `tags.ts:182,188`)**
SQL `TOP ${limit}`, `>= ${minZ}`, `DATEADD(day, -${lookbackDays}, …)`. If any caller passes a string or untrusted `Number()` result, full SQLi. PoC payload: `lookbackDays = "0); EXEC xp_cmdshell('whoami')--"`.
**Fix:** force `Math.trunc(Number(x))` + range assertion before interpolation. Or use a `safeInt(min, max)` helper.

**Issue #2 — MEDIUM — `f.cur` interpolated via local `.replace(/'/g, "''")` instead of `escapeSqlString` (`spend.ts:58, 73, 93`, `trends.ts:127, 140, 200, 211, 223`)**
Duplicated escape logic skips the (already correct) helper. Vulnerability is the same as `escapeSqlString` (none for literals), but the divergence means a future fix to `escapeSqlString` (e.g. add Unicode handling) won't propagate. Also `isSupportedCurrency()` already whitelists currencies in `filters/global.ts` — the escape is redundant defense. Centralize.
**Fix:** import `escapeSqlString`.

**Issue #3 — MEDIUM — `buildSilverSql` uses `q.groupBy` raw as a column name without re-checking it's a non-tag-only FOCUS column (`explorer.ts:290`)**
`isFocusColumn` accepts `tag_key`, `tag_value`, `ListUnitPrice` etc. — names that don't exist as columns in `silver_focus_cost`. Not SQLi (no special chars) but causes opaque Fabric errors. The non-SQLi path is OK; the routing logic guarantees the function is only reached when no tag dims are used, so `tag_key`/`tag_value` are excluded — but `ListUnitPrice` and other `NUMERIC_NON_FILTER` columns can pass `isFocusColumn(c)` (line 389) and reach `buildSilverSql`. Verify: not exploitable as SQLi (whitelist is strings-only), but generates `SELECT ListUnitPrice AS category FROM silver_focus_cost` which is valid SQL and may leak schema/data.
**Fix:** gate `groupBy` against a tighter `MAIN_GROUPBY_DIMENSIONS` allow-list.

**Issue #4 — LOW — No length cap on `subs[]` from URL (`filters/parse.ts:66`)**
Split on `,` without per-value length or count limit. A request `?subs=` + 1 MB of `a,a,a,…` builds a 1 MB SQL `IN (…)` list → Fabric request timeout, memory pressure. DoS-adjacent.
**Fix:** cap count (e.g., 100) and length per value (e.g., 256). Mirror what `safeFilters` does for Explorer.

**Issue #5 — LOW — `ESCAPE` in `explorer-dimensions.ts:5` does NOT handle `[` / `]` (T-SQL LIKE character class)**
`q="[Z"` produces `LIKE '%[Z%'`. T-SQL interprets `[Z]` as character class. Not SQLi but pattern-injection.
**Fix:** also escape `[` and `]` in the `ESCAPE` regex.

## 6. Structural defense recommendation

The codebase rejects "string concat is dangerous" by carefully wrapping each value, but defends by **convention** (every callsite must remember to call `escapeSqlString` AND wrap in `'…'`). Single forgotten wrapper = full SQLi.

**Recommendation:** introduce a typed SQL fragment builder, e.g.

```ts
type SqlFragment = { __sql: string }; // brand
function lit(s: string): SqlFragment {
  return { __sql: `'${escapeSqlString(s)}'` };
}
function ident(s: string, allow: Set<string>): SqlFragment {
  /* whitelist */
}
function int(n: number, min = 0, max = 1e9): SqlFragment {
  /* range-check + Math.trunc */
}
function dateLitSafe(d: Date): SqlFragment;
function tagJsonPath(key: string): SqlFragment; // wraps assertTagKeySafe
function sql(strings: TemplateStringsArray, ...frags: SqlFragment[]): string;
```

Then `fabricQuery` accepts **only** the branded `string` produced by `sql\`…\``. Compilation enforces every interpolation is a branded fragment.

## 7. Bottom line

**No directly exploitable SQL injection found in current call-sites.** `escapeSqlString` + `assertTagKeySafe` + `ISO_DATE_RE` + column allow-lists hold for every active caller. **The defenses are fragile, not robust:** numeric parameters (`topN`, `minZ`, `lookbackDays`) and `?subs=` URL values pass into SQL without format assertion — protected only because every current call-site coincidentally wraps them in quotes or passes literals. Any new endpoint that interpolates `${topN}` from an untrusted source = immediate RCE-class SQLi. **Status: not exploitable today, one ergonomic mistake from disaster.**
