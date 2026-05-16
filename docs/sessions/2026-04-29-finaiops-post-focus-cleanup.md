# FinAiOps Post-FOCUS Cleanup - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-validate and clean up FinAiOps after the post-bugfix FOCUS data-layer contract by aligning the AI schema prompt, daily history queries, trends queries, SQL guard, and unit tests with the stable PascalCase silver and snake_case gold contracts.

**Architecture:** Next.js app reads Microsoft Fabric SQL endpoint through `mssql` and local query modules in `apps/web/src/lib/fabric/queries/`; server services compose dashboard data; Anthropic tools use a guarded read-only SQL path and the FOCUS schema prompt.

**Tech Stack:** Next.js 16, React 19, TypeScript strict mode, Vitest, `node-sql-parser`, `mssql`, Anthropic SDK. Tests are Vitest tests under `apps/web/tests/unit/`. Type checks use `npx tsc --noEmit`.

**Out of scope:** Do not edit `/Users/juanperez/FOCUS`, deployment files, infrastructure files, tags, or remote refs. No task may run `git push` or create/push tags. _(Historic: an earlier version of this plan also excluded the sibling `kpi-platform` product, which has since been discontinued.)_

---

## File Map

| Path                                                                         | Action | Reason                                                                                               |
| ---------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------- |
| `/Users/juanperez/FinAiOps/apps/web/src/lib/anthropic/prompts/schema.ts`     | Modify | Document every live FOCUS gold table, silver PascalCase optional columns, and Option A carbon shape. |
| `/Users/juanperez/FinAiOps/apps/web/tests/unit/schema-prompt.test.ts`        | Modify | Strengthen prompt assertions for optional silver columns and carbon shape.                           |
| `/Users/juanperez/FinAiOps/apps/web/tests/unit/schema-prompt-parity.test.ts` | Create | Parity test for all audited FOCUS gold table names, keys, and removed columns.                       |
| `/Users/juanperez/FinAiOps/apps/web/src/lib/fabric/queries/spend.ts`         | Modify | Use `silver_focus_cost` for daily history older than the 35-day gold window.                         |
| `/Users/juanperez/FinAiOps/apps/web/tests/unit/daily-spend-query.test.ts`    | Create | Verify daily spend SQL splits older ranges between silver and gold.                                  |
| `/Users/juanperez/FinAiOps/apps/web/src/server/services/overview.ts`         | Modify | Remove stale comment saying `daily_spend_fact` lacks `service_category`.                             |
| `/Users/juanperez/FinAiOps/apps/web/src/server/services/trends.ts`           | Modify | Use daily `service_category` and query `silver_focus_cost` for older daily trend history.            |
| `/Users/juanperez/FinAiOps/apps/web/tests/unit/trends-query.test.ts`         | Create | Verify trends SQL uses `service_category` and silver fallback for older daily ranges.                |
| `/Users/juanperez/FinAiOps/apps/web/src/lib/sql-guard/index.ts`              | Modify | Remove stale `v_focus_cost` view from Fabric whitelist.                                              |
| `/Users/juanperez/FinAiOps/apps/web/tests/unit/sql-guard.test.ts`            | Modify | Verify `v_focus_cost` is rejected and current gold tables still pass.                                |

---

## Audit Decisions

| Checklist item                                 | Decision                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. `daily_spend_fact` prompt window            | Already documents last 35 days and tells AI to use `silver_focus_cost` with PascalCase for older daily history. Keep this behavior and protect it with parity tests in Task 1.                                                                                                                                                                                                                                          |
| A. `monthly_spend_by_tag` prompt grain         | Already documents `billing_currency` and does not list `service_category` or `service_name`. Keep and protect with parity tests in Task 1.                                                                                                                                                                                                                                                                              |
| A. `monthly_carbon_per_spend` cardinality      | Choose **Option A**. The live post-bugfix FOCUS entrypoint writes the five-key cost grain: `billing_month`, `sub_account_id`, `service_name`, `service_category`, `billing_currency`. This preserves multi-currency and service-category spend slices already emitted by the stable generator. FinAiOps must reflect that live contract in the prompt/tests. Editing the FOCUS spec file is outside this FinAiOps plan. |
| A. `daily_anomaly_baseline` prompt columns     | Prompt uses `rolling_30d_avg`, `rolling_30d_stddev`, `rolling_90d_avg`, `z_score`, `anomaly_method`, and `is_anomaly`. Keep and protect with parity tests in Task 1.                                                                                                                                                                                                                                                    |
| A. `silver_focus_cost` prompt optional columns | Change needed. Current prompt lists only a subset of `_FOCUS_OPTIONAL_STANDARD_COLUMNS`. Task 1 lists all audited optional PascalCase columns.                                                                                                                                                                                                                                                                          |
| B. `spend.ts` daily history                    | Change needed. `getDailySpend` always queries `daily_spend_fact`, but overview defaults to a 90-day daily series while FOCUS only keeps 35 days in that table. Task 2 adds a silver fallback for older daily history.                                                                                                                                                                                                   |
| B. `tags.ts` billing currency                  | No code change. `getMonthlySpendByTag` filters `monthly_spend_by_tag.billing_currency`, and `getCoverageByService` applies currency in both `spend_by_cat` and `tagged_per_sub`.                                                                                                                                                                                                                                        |
| B. `anomalies.ts` column names                 | No schema change. SQL references `daily_anomaly_baseline.rolling_30d_avg` and `z_score`, not removed `baseline_*` columns. `baseline_30d` remains only an app-level display alias.                                                                                                                                                                                                                                      |
| B. `dimensions.ts` silver-direct queries       | No code change. It does not query silver directly; it uses the local sub-account map and `monthly_spend_fact` for services/currencies.                                                                                                                                                                                                                                                                                  |
| B. trends daily flow                           | Change needed. Day/week trends use `daily_spend_fact`; explicit ranges older than 35 days need `silver_focus_cost`, and day trends should use the newly available `service_category` column. Task 3 covers both.                                                                                                                                                                                                        |
| C. TypeScript interfaces                       | No dedicated type task. Query result interfaces match selected columns. Task 2/3 keep `DailySpendRow.service_category` populated and preserve app-level display aliases.                                                                                                                                                                                                                                                |
| C. SQL guard                                   | Change needed. The guard still allows stale `v_focus_cost`, but FOCUS removed that redundant view. Task 4 removes it and verifies current table allowlisting.                                                                                                                                                                                                                                                           |
| D. tests parity                                | Change needed. Existing tests cover 47 cases but lack a contract parity test. Task 1 creates `schema-prompt-parity.test.ts`.                                                                                                                                                                                                                                                                                            |
| E. carbon decision                             | Option A, implemented in Task 1 as FinAiOps prompt/test documentation of the five-key live contract.                                                                                                                                                                                                                                                                                                                    |
| F. commit `48cb031`                            | Partially still valid. PascalCase silver, daily `service_category`, `billing_currency` on tag table, and anomaly rolling columns are correct, but optional silver columns and carbon table documentation are incomplete. Task 1 fixes the drift.                                                                                                                                                                        |
| F. commit `d91e277`                            | Safe. FOCUS `daily_spend_fact` now includes `service_category`. Task 2 preserves that mapping while adding older-history fallback.                                                                                                                                                                                                                                                                                      |
| F. commit `0919f8f`                            | Safe. FOCUS `monthly_spend_by_tag` now includes `billing_currency`, and the current query applies it to both relevant CTEs.                                                                                                                                                                                                                                                                                             |

---

## Task 1: Align the FOCUS schema prompt and add prompt parity tests

**Files:**

- Modify: `/Users/juanperez/FinAiOps/apps/web/src/lib/anthropic/prompts/schema.ts`
- Modify: `/Users/juanperez/FinAiOps/apps/web/tests/unit/schema-prompt.test.ts`
- Create: `/Users/juanperez/FinAiOps/apps/web/tests/unit/schema-prompt-parity.test.ts`

- [ ] **Step 1: Write the failing prompt tests first**

Replace `/Users/juanperez/FinAiOps/apps/web/tests/unit/schema-prompt.test.ts` with:

```typescript
import { describe, it, expect } from 'vitest';
import { FOCUS_SCHEMA_PROMPT } from '../../src/lib/anthropic/prompts/schema';

function sectionFor(title: string): string {
  const marker = `## ${title}`;
  const start = FOCUS_SCHEMA_PROMPT.indexOf(marker);
  expect(start).toBeGreaterThanOrEqual(0);
  const next = FOCUS_SCHEMA_PROMPT.indexOf('\n## ', start + marker.length);
  return next === -1 ? FOCUS_SCHEMA_PROMPT.slice(start) : FOCUS_SCHEMA_PROMPT.slice(start, next);
}

describe('FOCUS_SCHEMA_PROMPT', () => {
  it('does not reference removed baseline anomaly column names', () => {
    expect(FOCUS_SCHEMA_PROMPT).not.toContain('baseline_30d');
    expect(FOCUS_SCHEMA_PROMPT).not.toContain('baseline_90d');
  });

  it('references the live rolling anomaly columns', () => {
    const section = sectionFor('daily_anomaly_baseline');
    expect(section).toContain('rolling_30d_avg');
    expect(section).toContain('rolling_30d_stddev');
    expect(section).toContain('rolling_90d_avg');
    expect(section).toContain('anomaly_method');
    expect(section).toContain('is_anomaly');
  });

  it('documents service_category on daily_spend_fact', () => {
    expect(sectionFor('daily_spend_fact')).toContain('service_category');
  });

  it('silver_focus_cost documents PascalCase required and optional columns', () => {
    const section = sectionFor('silver_focus_cost');
    for (const column of [
      'ChargePeriodStart',
      'SubAccountId',
      'BilledCost',
      'EffectiveCost',
      'PricingCurrency',
      'InvoiceId',
      'BillingAccountId',
      'CommitmentDiscountId',
      'AvailabilityZone',
      'SkuPriceId',
      'SubAccountName',
    ]) {
      expect(section).toContain(column);
    }
  });

  it('documents monthly_carbon_per_spend as the chosen five-key live contract', () => {
    const section = sectionFor('monthly_carbon_per_spend');
    for (const column of [
      'billing_month',
      'sub_account_id',
      'service_name',
      'service_category',
      'billing_currency',
      'effective_cost',
      'co2e_kg',
      'carbon_intensity',
    ]) {
      expect(section).toContain(column);
    }
  });
});
```

Create `/Users/juanperez/FinAiOps/apps/web/tests/unit/schema-prompt-parity.test.ts` with:

```typescript
import { describe, it, expect } from 'vitest';
import { FOCUS_SCHEMA_PROMPT } from '../../src/lib/anthropic/prompts/schema';

const GOLD_TABLE_KEYS: Record<string, string[]> = {
  daily_spend_fact: [
    'charge_period_start',
    'sub_account_id',
    'region_id',
    'service_name',
    'service_category',
    'charge_category',
    'billing_currency',
  ],
  daily_anomaly_baseline: ['charge_period_start', 'sub_account_id', 'service_name', 'region_id'],
  monthly_spend_fact: [
    'billing_month',
    'sub_account_id',
    'service_name',
    'service_category',
    'charge_category',
    'billing_currency',
    'pricing_currency',
  ],
  monthly_spend_by_tag: [
    'billing_month',
    'sub_account_id',
    'billing_currency',
    'tag_key',
    'tag_value',
  ],
  monthly_commitment: ['billing_month', 'commitment_id', 'commitment_type', 'service_category'],
  monthly_invoice: ['invoice_id', 'sub_account_id', 'billing_period_start', 'invoice_issuer_name'],
  monthly_marketplace: [
    'billing_month',
    'sub_account_id',
    'marketplace_publisher',
    'marketplace_offer',
  ],
  monthly_unit_cost: ['billing_month', 'sub_account_id', 'resource_type', 'sku_id', 'region_id'],
  monthly_savings_rate: ['billing_month', 'sub_account_id', 'service_name'],
  monthly_carbon_per_spend: [
    'billing_month',
    'sub_account_id',
    'service_name',
    'service_category',
    'billing_currency',
  ],
};

const REMOVED_GOLD_COLUMNS_BY_SECTION: Record<string, string[]> = {
  daily_spend_fact: ['sub_account_name'],
  daily_anomaly_baseline: ['baseline_30d', 'baseline_90d', 'billed_cost'],
  monthly_spend_fact: ['list_cost', 'consumed_quantity'],
  monthly_spend_by_tag: ['service_category', 'service_name', 'charge_period_start'],
  monthly_commitment: ['effective_savings'],
};

function sectionFor(table: string): string {
  const marker = `## ${table}`;
  const start = FOCUS_SCHEMA_PROMPT.indexOf(marker);
  expect(start).toBeGreaterThanOrEqual(0);
  const next = FOCUS_SCHEMA_PROMPT.indexOf('\n## ', start + marker.length);
  return next === -1 ? FOCUS_SCHEMA_PROMPT.slice(start) : FOCUS_SCHEMA_PROMPT.slice(start, next);
}

describe('FOCUS schema prompt parity with audited post-bugfix gold contract', () => {
  it('lists every audited gold table from the FOCUS spec', () => {
    for (const table of Object.keys(GOLD_TABLE_KEYS)) {
      expect(FOCUS_SCHEMA_PROMPT).toContain(`## ${table}`);
    }
  });

  it('lists every audited key column for each gold table', () => {
    for (const [table, keys] of Object.entries(GOLD_TABLE_KEYS)) {
      const section = sectionFor(table);
      for (const key of keys) {
        expect(section).toContain(key);
      }
    }
  });

  it('does not list columns removed from the live gold contract inside those table sections', () => {
    for (const [table, removedColumns] of Object.entries(REMOVED_GOLD_COLUMNS_BY_SECTION)) {
      const section = sectionFor(table);
      for (const column of removedColumns) {
        expect(section).not.toContain(column);
      }
    }
  });

  it('does not mention the removed v_focus_cost view', () => {
    expect(FOCUS_SCHEMA_PROMPT).not.toContain('v_focus_cost');
  });
});
```

- [ ] **Step 2: Run the failing tests and verify red**

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run tests/unit/schema-prompt.test.ts tests/unit/schema-prompt-parity.test.ts
```

Expected red before the fix: the prompt does not document all optional PascalCase silver columns and does not have a dedicated five-key `monthly_carbon_per_spend` section.

- [ ] **Step 3: Fix the prompt**

Replace `/Users/juanperez/FinAiOps/apps/web/src/lib/anthropic/prompts/schema.ts` with:

```typescript
export const FOCUS_SCHEMA_PROMPT = `You have access to the following SQL Server tables in the FOCUS data layer (Microsoft Fabric, read-only):

## silver_focus_cost
Granularity: one row per cost line; full history; all Azure charges. Columns are PascalCase FOCUS standard names.
- ChargePeriodStart (date), ChargePeriodEnd (date), BillingPeriodStart (date), BillingPeriodEnd (date)
- SubAccountId (string), SubAccountName (string), BillingAccountId (string), BillingAccountName (string)
- ServiceName (string), ServiceCategory (string), RegionId (string), RegionName (string), AvailabilityZone (string)
- ResourceId (string), ResourceName (string), ResourceType (string)
- ChargeCategory (string: 'Usage' | 'Tax' | 'Credit' | 'Adjustment'), ChargeClass (string), ChargeFrequency (string), ChargeSubcategory (string)
- BilledCost (decimal), EffectiveCost (decimal), ListCost (decimal), ContractedCost (decimal)
- ConsumedQuantity (decimal), PricingQuantity (decimal), ListUnitPrice (decimal), ContractedUnitPrice (decimal)
- BillingCurrency (string), PricingCurrency (string), PricingCategory (string), PricingUnit (string), ConsumedUnit (string)
- InvoiceId (string), InvoiceIssuerName (string)
- ProviderName (string), PublisherName (string), PublisherType (string)
- MarketplacePublisher (string), MarketplaceOffer (string)
- CommitmentDiscountCategory (string), CommitmentDiscountId (string), CommitmentDiscountName (string), CommitmentDiscountStatus (string), CommitmentDiscountType (string)
- CapacityReservationId (string), CapacityReservationStatus (string)
- SkuId (string), SkuPriceId (string)
- Tags (MapType; NOT queryable from T-SQL; use monthly_spend_by_tag for tag analysis)
Optional FOCUS columns above are backfilled as typed nulls when Cost Management omits them.

## daily_spend_fact
Granularity: one row per day x subaccount x region x service x service_category x charge_category x billing_currency. This table contains only the last 35 days.
- Keys: charge_period_start (date), sub_account_id, region_id, service_name, service_category, charge_category, billing_currency
- Metrics: billed_cost (decimal), effective_cost (decimal)
For historical daily data beyond 35 days, query silver_focus_cost directly using PascalCase columns.

## daily_anomaly_baseline
Granularity: full-history daily anomaly baseline per subaccount x service x region.
- Keys: charge_period_start (date), sub_account_id, service_name, region_id
- Metrics: effective_cost (decimal), rolling_30d_avg (decimal), rolling_30d_stddev (decimal), rolling_90d_avg (decimal)
- z_score (decimal, signed; positive means spike, negative means drop)
- anomaly_method (string: 'z_score' | 'absolute_or_percent_deviation' | 'insufficient_history')
- is_anomaly (bit: 1 when anomaly detected)

## monthly_spend_fact
Granularity: one row per month x subaccount x service x service_category x charge_category x billing_currency x pricing_currency.
- Keys: billing_month (date, first of month), sub_account_id, service_name, service_category, charge_category, billing_currency, pricing_currency
- Metrics: billed_cost (decimal), effective_cost (decimal)

## monthly_spend_by_tag
Granularity: one row per month x subaccount x billing_currency x tag_key x tag_value. Includes an '_untagged_' bucket.
- Keys: billing_month (date), sub_account_id, billing_currency, tag_key, tag_value
- Metrics: billed_cost (decimal), effective_cost (decimal), resource_count (int)
This table has tag grain only. Join or compare to monthly_spend_fact only at compatible grains.

## monthly_commitment
Granularity: one row per month x commitment x type x service_category.
- Keys: billing_month (date), commitment_id, commitment_type, service_category
- Metrics: purchased (decimal), utilized (decimal), wasted (decimal), coverage_percent (decimal)

## monthly_invoice
Granularity: one row per invoice x subaccount x billing period x issuer.
- Keys: invoice_id, sub_account_id, billing_period_start, invoice_issuer_name
- Metrics: total_billed (decimal), corrections (decimal), taxes (decimal), credits (decimal)

## monthly_marketplace
Granularity: one row per month x subaccount x marketplace publisher x marketplace offer.
- Keys: billing_month (date), sub_account_id, marketplace_publisher, marketplace_offer
- Metrics: billed_cost (decimal), effective_cost (decimal)

## monthly_unit_cost
Granularity: one row per month x subaccount x resource_type x sku_id x region.
- Keys: billing_month (date), sub_account_id, resource_type, sku_id, region_id
- Metrics: total_cost (decimal), total_units (decimal), cost_per_unit (decimal)

## monthly_savings_rate
Granularity: one row per month x subaccount x service.
- Keys: billing_month (date), sub_account_id, service_name
- Metrics: effective_cost (decimal), ondemand_equivalent (decimal), savings_rate (decimal)

## monthly_carbon_per_spend
Chosen contract: Option A, the live post-bugfix FOCUS output preserves the five-key monthly cost grain.
- Keys: billing_month (date), sub_account_id, service_name, service_category, billing_currency
- Metrics: effective_cost (decimal), co2e_kg (decimal), carbon_intensity (decimal; co2e_kg / effective_cost)
The emissions source joins on billing_month, sub_account_id, and service_name, while the output preserves service_category and billing_currency from the monthly cost grain.

## Conventions
- Gold tables use snake_case columns.
- silver_focus_cost uses PascalCase FOCUS standard columns.
- Multi-subscription: all subscriptions share the same tables. Always filter by sub_account_id or SubAccountId when analyzing a single subscription.
- Multi-currency: always filter by billing_currency or BillingCurrency, or convert before summing across currencies.
- Tags: querying Tags directly is not possible from T-SQL. Use monthly_spend_by_tag for tag-based analysis.

## Allowed query patterns
- SELECT, WITH, JOIN, WHERE, GROUP BY, ORDER BY, TOP N.
- No DDL, no UDFs, no OPENROWSET. Only SELECT statements.
- Always include date range filters to avoid full scans.
`;
```

- [ ] **Step 4: Run the tests and verify green**

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run tests/unit/schema-prompt.test.ts tests/unit/schema-prompt-parity.test.ts
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
cd /Users/juanperez/FinAiOps
git add apps/web/src/lib/anthropic/prompts/schema.ts apps/web/tests/unit/schema-prompt.test.ts apps/web/tests/unit/schema-prompt-parity.test.ts
git commit -m "fix(ai): align FOCUS schema prompt with post-bugfix contract"
```

---

## Task 2: Add a silver fallback for daily spend history older than 35 days

**Files:**

- Modify: `/Users/juanperez/FinAiOps/apps/web/src/lib/fabric/queries/spend.ts`
- Create: `/Users/juanperez/FinAiOps/apps/web/tests/unit/daily-spend-query.test.ts`
- Modify: `/Users/juanperez/FinAiOps/apps/web/src/server/services/overview.ts`

- [ ] **Step 1: Write the failing daily spend query tests**

Create `/Users/juanperez/FinAiOps/apps/web/tests/unit/daily-spend-query.test.ts` with:

```typescript
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const captured: { sql: string[] } = { sql: [] };

vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    captured.sql.push(q);
    return [];
  }),
}));

beforeEach(() => {
  captured.sql = [];
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-04-30T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('getDailySpend daily history source selection', () => {
  it('uses daily_spend_fact only when the requested range is inside the 35-day gold window', async () => {
    const { getDailySpend } = await import('../../src/lib/fabric/queries/spend');

    await getDailySpend({
      from: new Date('2026-04-01T00:00:00Z'),
      to: new Date('2026-04-30T00:00:00Z'),
      currency: 'USD',
    });

    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).not.toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain("charge_period_start >= '2026-04-01'");
  });

  it('splits ranges older than the gold window between silver_focus_cost and daily_spend_fact', async () => {
    const { getDailySpend } = await import('../../src/lib/fabric/queries/spend');

    await getDailySpend({
      from: new Date('2026-01-01T00:00:00Z'),
      to: new Date('2026-04-30T00:00:00Z'),
      currency: 'USD',
      subAccountIds: ['sub-a'],
      serviceNames: ['Virtual Machines'],
    });

    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).toContain('UNION ALL');
    expect(captured.sql[0]).toContain("ChargePeriodStart < '2026-03-26'");
    expect(captured.sql[0]).toContain("charge_period_start >= '2026-03-26'");
    expect(captured.sql[0]).toContain("BillingCurrency = 'USD'");
    expect(captured.sql[0]).toContain("billing_currency = 'USD'");
    expect(captured.sql[0]).toContain("SubAccountId IN ('sub-a')");
    expect(captured.sql[0]).toContain("sub_account_id IN ('sub-a')");
    expect(captured.sql[0]).toContain("ServiceName IN ('Virtual Machines')");
    expect(captured.sql[0]).toContain("service_name IN ('Virtual Machines')");
  });
});
```

- [ ] **Step 2: Run the failing test and verify red**

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run tests/unit/daily-spend-query.test.ts
```

Expected red before the fix: the older range SQL only queries `daily_spend_fact` and does not contain `silver_focus_cost`, `ChargePeriodStart`, or `UNION ALL`.

- [ ] **Step 3: Fix `getDailySpend`**

Replace `/Users/juanperez/FinAiOps/apps/web/src/lib/fabric/queries/spend.ts` with:

```typescript
import { fabricQuery } from '../pool';
import { subAccountName } from '../sub-account-map';

export interface DailySpendRow {
  charge_period_start: Date;
  sub_account_id: string;
  sub_account_name: string;
  service_name: string;
  service_category: string | null;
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

function quoteList(values: string[]): string {
  return values.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
}

function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function utcDateOnly(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function dailyGoldCutoff(today = new Date()): Date {
  const cutoff = utcDateOnly(today);
  cutoff.setUTCDate(cutoff.getUTCDate() - 35);
  return cutoff;
}

function firstOfMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function addMonths(d: Date, months: number): Date {
  const monthStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(
    Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      monthStart.getUTCFullYear(),
      monthStart.getUTCMonth(),
      Math.min(d.getUTCDate(), lastDay),
    ),
  );
}

function withDefaultMonthlyRange(f: SpendFilters): SpendFilters {
  if (f.from || f.to) return f;
  return { ...f, from: firstOfMonth(), to: new Date() };
}

function shiftMonthlyRange(f: SpendFilters, months: number): SpendFilters {
  return {
    ...f,
    from: f.from ? addMonths(f.from, months) : undefined,
    to: f.to ? addMonths(f.to, months) : undefined,
  };
}

function buildDailyWhere(f: SpendFilters): string {
  const clauses: string[] = ['1=1'];
  if (f.from) clauses.push(`charge_period_start >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`charge_period_start <= '${dateLit(f.to)}'`);
  if (f.currency) clauses.push(`billing_currency = '${f.currency.replace(/'/g, "''")}'`);
  if (f.subAccountIds?.length) {
    clauses.push(`sub_account_id IN (${quoteList(f.subAccountIds)})`);
  }
  if (f.serviceNames?.length) {
    clauses.push(`service_name IN (${quoteList(f.serviceNames)})`);
  }
  return clauses.join(' AND ');
}

function buildSilverDailyWhere(f: SpendFilters, before?: Date): string {
  const clauses: string[] = ['1=1'];
  if (f.from) clauses.push(`ChargePeriodStart >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`ChargePeriodStart <= '${dateLit(f.to)}'`);
  if (before) clauses.push(`ChargePeriodStart < '${dateLit(before)}'`);
  if (f.currency) clauses.push(`BillingCurrency = '${f.currency.replace(/'/g, "''")}'`);
  if (f.subAccountIds?.length) {
    clauses.push(`SubAccountId IN (${quoteList(f.subAccountIds)})`);
  }
  if (f.serviceNames?.length) {
    clauses.push(`ServiceName IN (${quoteList(f.serviceNames)})`);
  }
  return clauses.join(' AND ');
}

function buildMonthlyWhere(f: SpendFilters): string {
  const clauses: string[] = ['1=1'];
  if (f.from) clauses.push(`billing_month >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`billing_month <= '${dateLit(f.to)}'`);
  if (f.currency) clauses.push(`billing_currency = '${f.currency.replace(/'/g, "''")}'`);
  if (f.subAccountIds?.length) {
    clauses.push(`sub_account_id IN (${quoteList(f.subAccountIds)})`);
  }
  if (f.serviceNames?.length) {
    clauses.push(`service_name IN (${quoteList(f.serviceNames)})`);
  }
  return clauses.join(' AND ');
}

interface RawDailySpend {
  charge_period_start: Date;
  sub_account_id: string;
  service_name: string;
  service_category: string | null;
  region_id: string;
  charge_category: string;
  billing_currency: string;
  total_billed: number;
}

function shouldQuerySilverDaily(f: SpendFilters, cutoff: Date): boolean {
  const fromBeforeCutoff = f.from !== undefined && f.from.getTime() < cutoff.getTime();
  const toBeforeCutoff = f.to !== undefined && f.to.getTime() < cutoff.getTime();
  return fromBeforeCutoff || (f.from === undefined && toBeforeCutoff);
}

function shouldQueryGoldDaily(f: SpendFilters, cutoff: Date): boolean {
  return f.to === undefined || f.to.getTime() >= cutoff.getTime();
}

function maxDate(a: Date | undefined, b: Date): Date {
  if (!a) return b;
  return a.getTime() > b.getTime() ? a : b;
}

export async function getDailySpend(f: SpendFilters): Promise<DailySpendRow[]> {
  const cutoff = dailyGoldCutoff();
  const selects: string[] = [];

  if (shouldQuerySilverDaily(f, cutoff)) {
    const where = buildSilverDailyWhere(f, cutoff);
    selects.push(`
      SELECT ChargePeriodStart AS charge_period_start,
             SubAccountId AS sub_account_id,
             ServiceName AS service_name,
             ServiceCategory AS service_category,
             RegionId AS region_id,
             ChargeCategory AS charge_category,
             BillingCurrency AS billing_currency,
             SUM(BilledCost) AS total_billed
      FROM silver_focus_cost
      WHERE ${where}
      GROUP BY ChargePeriodStart, SubAccountId, ServiceName,
               ServiceCategory, RegionId, ChargeCategory, BillingCurrency
    `);
  }

  if (shouldQueryGoldDaily(f, cutoff)) {
    const where = buildDailyWhere({ ...f, from: maxDate(f.from, cutoff) });
    selects.push(`
      SELECT charge_period_start, sub_account_id, service_name,
             service_category, region_id, charge_category, billing_currency,
             SUM(billed_cost) AS total_billed
      FROM daily_spend_fact
      WHERE ${where}
      GROUP BY charge_period_start, sub_account_id, service_name,
               service_category, region_id, charge_category, billing_currency
    `);
  }

  if (selects.length === 0) return [];

  const rows = await fabricQuery<RawDailySpend>(`
    ${selects.join('\n    UNION ALL\n')}
    ORDER BY charge_period_start
  `);

  return rows.map((r) => ({
    charge_period_start: r.charge_period_start,
    sub_account_id: r.sub_account_id,
    sub_account_name: subAccountName(r.sub_account_id),
    service_name: r.service_name,
    service_category: r.service_category ?? null,
    region: r.region_id,
    charge_category: r.charge_category,
    billing_currency: r.billing_currency,
    total_billed: Number(r.total_billed),
  }));
}

export async function getMonthlySpendByService(
  f: SpendFilters & { topN?: number },
): Promise<Array<{ service_name: string; total: number }>> {
  const limit = f.topN ?? 10;
  const where = buildMonthlyWhere(withDefaultMonthlyRange(f));
  return fabricQuery(`
    SELECT TOP ${limit} service_name, SUM(billed_cost) AS total
    FROM monthly_spend_fact
    WHERE ${where}
    GROUP BY service_name
    ORDER BY total DESC
  `);
}

export async function getMoMComparison(
  f: SpendFilters,
): Promise<{ current: number; previous: number; deltaPct: number }> {
  const currentWhere = buildMonthlyWhere(withDefaultMonthlyRange(f));
  const previousWhere = buildMonthlyWhere(shiftMonthlyRange(withDefaultMonthlyRange(f), -1));
  const r = await fabricQuery<{ period: string; total: number }>(`
    WITH cur AS (
      SELECT 'current' AS period, SUM(billed_cost) AS total FROM monthly_spend_fact
      WHERE ${currentWhere}
    ),
    prev AS (
      SELECT 'previous' AS period, SUM(billed_cost) AS total FROM monthly_spend_fact
      WHERE ${previousWhere}
    )
    SELECT * FROM cur UNION ALL SELECT * FROM prev
  `);
  const current = Number(r.find((x) => x.period === 'current')?.total ?? 0);
  const previous = Number(r.find((x) => x.period === 'previous')?.total ?? 0);
  const deltaPct = previous === 0 ? 0 : ((current - previous) / previous) * 100;
  return { current, previous, deltaPct };
}
```

Replace `/Users/juanperez/FinAiOps/apps/web/src/server/services/overview.ts` with:

```typescript
import { isFakeMode } from '@/lib/data/source';
import {
  fakeDailySpend,
  fakeMoMComparison,
  fakeTopServicesThisMonth,
  fakeAnomalies,
  fakeTagSpend,
} from '@/lib/data/fake-data';
import {
  getDailySpend,
  getMonthlySpendByService,
  getMoMComparison,
} from '@/lib/fabric/queries/spend';
import { listAnomalies } from '@/lib/fabric/queries/anomalies';
import { getMonthlySpendByTag } from '@/lib/fabric/queries/tags';
import type { GlobalFilters } from '@/lib/filters/global';

export interface OverviewData {
  mom: { current: number; previous: number; deltaPct: number };
  topServices: Array<{ service_name: string; total: number }>;
  dailySeries: Array<Record<string, unknown>>;
  anomaliesCount: number;
  coveragePct: number;
}

function lastNDays(n: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}

function buildDailySeries(
  rows: Array<{
    charge_period_start: Date;
    service_category?: string | null;
    service_name?: string;
    total_billed: number;
  }>,
): Array<Record<string, unknown>> {
  const byDay = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const day = new Date(r.charge_period_start).toISOString().slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, { day });
    const entry = byDay.get(day)!;
    const k = r.service_category ?? r.service_name ?? 'Other';
    entry[k] = (Number(entry[k] ?? 0) + Number(r.total_billed)) as number;
  }
  return Array.from(byDay.values()).sort((a, b) => String(a.day).localeCompare(String(b.day)));
}

export async function getOverviewData(filters: GlobalFilters): Promise<OverviewData> {
  if (isFakeMode()) {
    const daily = fakeDailySpend(90);
    const tagSpend = fakeTagSpend('Application');
    const tagged = tagSpend
      .filter((r) => r.tag_value !== '_untagged_')
      .reduce((a, b) => a + b.total_cost, 0);
    const total = tagSpend.reduce((a, b) => a + b.total_cost, 0);
    return {
      mom: fakeMoMComparison(),
      topServices: fakeTopServicesThisMonth(),
      dailySeries: buildDailySeries(daily),
      anomaliesCount: fakeAnomalies().length,
      coveragePct: total === 0 ? 0 : (tagged / total) * 100,
    };
  }

  const baseFilters = {
    subAccountIds: filters.subs,
    from: filters.from ?? undefined,
    to: filters.to ?? undefined,
    currency: filters.cur,
  };
  const [mom, top, daily, anomalies, tagSpend] = await Promise.all([
    getMoMComparison(baseFilters),
    getMonthlySpendByService({ ...baseFilters, topN: 10 }),
    getDailySpend({ ...baseFilters, from: filters.from ?? lastNDays(90) }),
    listAnomalies({
      from: filters.from ?? lastNDays(7),
      to: filters.to ?? undefined,
      subAccountIds: filters.subs,
      currency: filters.cur,
      minZScore: 2,
      topN: 50,
    }),
    getMonthlySpendByTag({
      tagKey: 'Application',
      from: filters.from ?? undefined,
      to: filters.to ?? undefined,
      subAccountIds: filters.subs,
      currency: filters.cur,
    }),
  ]);

  const tagged = tagSpend
    .filter((r) => r.tag_value !== '_untagged_')
    .reduce((a, b) => a + Number(b.total_cost), 0);
  const total = tagSpend.reduce((a, b) => a + Number(b.total_cost), 0);

  return {
    mom: {
      current: mom.current,
      previous: mom.previous,
      deltaPct: mom.deltaPct,
    },
    topServices: top.map((s) => ({ service_name: s.service_name, total: Number(s.total) })),
    dailySeries: buildDailySeries(
      daily.map((r) => ({
        charge_period_start: r.charge_period_start,
        service_category: r.service_category,
        service_name: r.service_name,
        total_billed: Number(r.total_billed),
      })),
    ),
    anomaliesCount: anomalies.length,
    coveragePct: total === 0 ? 0 : (tagged / total) * 100,
  };
}
```

- [ ] **Step 4: Run the tests and verify green**

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run tests/unit/daily-spend-query.test.ts tests/unit/fabric-queries.test.ts
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
cd /Users/juanperez/FinAiOps
git add apps/web/src/lib/fabric/queries/spend.ts apps/web/src/server/services/overview.ts apps/web/tests/unit/daily-spend-query.test.ts
git commit -m "fix(spend): query silver for daily history beyond gold window"
```

---

## Task 3: Fix trends daily service_category and older history source

**Files:**

- Modify: `/Users/juanperez/FinAiOps/apps/web/src/server/services/trends.ts`
- Create: `/Users/juanperez/FinAiOps/apps/web/tests/unit/trends-query.test.ts`

- [ ] **Step 1: Write the failing trends query tests**

Create `/Users/juanperez/FinAiOps/apps/web/tests/unit/trends-query.test.ts` with:

```typescript
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlobalFilters } from '../../src/lib/filters/global';

const captured: { sql: string[] } = { sql: [] };

vi.mock('../../src/lib/data/source', () => ({
  isFakeMode: () => false,
}));

vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    captured.sql.push(q);
    return [];
  }),
}));

const baseFilters: GlobalFilters = {
  subs: [],
  from: new Date('2026-04-01T00:00:00Z'),
  to: new Date('2026-04-30T00:00:00Z'),
  cur: 'USD',
};

beforeEach(() => {
  captured.sql = [];
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-04-30T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('getTrendSeries daily query contract', () => {
  it('uses daily service_category instead of falling back to service_name', async () => {
    const { getTrendSeries } = await import('../../src/server/services/trends');

    await getTrendSeries(baseFilters, 'day', 'service_category');

    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).toContain('service_category AS category');
    expect(captured.sql[0]).not.toContain('service_name AS category');
  });

  it('uses silver_focus_cost for daily trend history older than the 35-day gold window', async () => {
    const { getTrendSeries } = await import('../../src/server/services/trends');

    await getTrendSeries(
      {
        ...baseFilters,
        from: new Date('2026-01-01T00:00:00Z'),
        subs: ['sub-a'],
      },
      'day',
      'service_category',
    );

    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).toContain('UNION ALL');
    expect(captured.sql[0]).toContain('ServiceCategory AS category');
    expect(captured.sql[0]).toContain('service_category AS category');
    expect(captured.sql[0]).toContain("ChargePeriodStart < '2026-03-26'");
    expect(captured.sql[0]).toContain("charge_period_start >= '2026-03-26'");
    expect(captured.sql[0]).toContain("SubAccountId IN ('sub-a')");
    expect(captured.sql[0]).toContain("sub_account_id IN ('sub-a')");
  });
});
```

- [ ] **Step 2: Run the failing test and verify red**

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run tests/unit/trends-query.test.ts
```

Expected red before the fix: day trends use `service_name AS category` for `stackBy='service_category'`, and older ranges do not reference `silver_focus_cost`.

- [ ] **Step 3: Fix trends query generation**

Replace `/Users/juanperez/FinAiOps/apps/web/src/server/services/trends.ts` with:

```typescript
import { fabricQuery } from '@/lib/fabric/pool';
import { isFakeMode } from '@/lib/data/source';
import { fakeDailySpend } from '@/lib/data/fake-data';
import type { GlobalFilters } from '@/lib/filters/global';

export type Granularity = 'day' | 'week' | 'month';
export type StackBy =
  | 'service_category'
  | 'service_name'
  | 'sub_account_name'
  | 'region'
  | 'charge_category';

export interface TrendRow {
  period: string;
  [category: string]: string | number;
}

interface RawTrendRow {
  period: string | Date;
  category: string | null;
  total: number;
}

function pivotToStacked(
  rows: Array<{ period: string; category: string; total: number }>,
): TrendRow[] {
  const map = new Map<string, TrendRow>();
  for (const r of rows) {
    if (!map.has(r.period)) map.set(r.period, { period: r.period });
    const entry = map.get(r.period)!;
    entry[r.category] = (Number(entry[r.category] ?? 0) + Number(r.total)) as number;
  }
  return Array.from(map.values()).sort((a, b) => String(a.period).localeCompare(String(b.period)));
}

function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function quoteList(values: string[]): string {
  return values.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
}

function utcDateOnly(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function dailyGoldCutoff(today = new Date()): Date {
  const cutoff = utcDateOnly(today);
  cutoff.setUTCDate(cutoff.getUTCDate() - 35);
  return cutoff;
}

function dailyStackColumns(stackBy: StackBy): { gold: string; silver: string } {
  switch (stackBy) {
    case 'service_category':
      return { gold: 'service_category', silver: 'ServiceCategory' };
    case 'service_name':
      return { gold: 'service_name', silver: 'ServiceName' };
    case 'sub_account_name':
      return { gold: 'sub_account_id', silver: 'SubAccountId' };
    case 'region':
      return { gold: 'region_id', silver: 'RegionId' };
    case 'charge_category':
      return { gold: 'charge_category', silver: 'ChargeCategory' };
  }
}

function monthlyStackColumn(stackBy: StackBy): string {
  if (stackBy === 'sub_account_name') return 'sub_account_id';
  if (stackBy === 'region') return 'service_category';
  return stackBy;
}

function shouldQuerySilverDaily(f: GlobalFilters, cutoff: Date): boolean {
  const fromBeforeCutoff = f.from !== null && f.from.getTime() < cutoff.getTime();
  const toBeforeCutoff = f.to !== null && f.to.getTime() < cutoff.getTime();
  return fromBeforeCutoff || (f.from === null && toBeforeCutoff);
}

function shouldQueryGoldDaily(f: GlobalFilters, cutoff: Date): boolean {
  return f.to === null || f.to.getTime() >= cutoff.getTime();
}

function buildGoldDailyWhere(f: GlobalFilters, cutoff: Date): string {
  const clauses = [`billing_currency = '${f.cur.replace(/'/g, "''")}'`];
  if (f.from && f.from.getTime() > cutoff.getTime()) {
    clauses.push(`charge_period_start >= '${dateLit(f.from)}'`);
  } else {
    clauses.push(`charge_period_start >= '${dateLit(cutoff)}'`);
  }
  if (f.to) clauses.push(`charge_period_start <= '${dateLit(f.to)}'`);
  if (f.subs.length) clauses.push(`sub_account_id IN (${quoteList(f.subs)})`);
  return clauses.join(' AND ');
}

function buildSilverDailyWhere(f: GlobalFilters, cutoff: Date): string {
  const clauses = [
    `BillingCurrency = '${f.cur.replace(/'/g, "''")}'`,
    `ChargePeriodStart < '${dateLit(cutoff)}'`,
  ];
  if (f.from) clauses.push(`ChargePeriodStart >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`ChargePeriodStart <= '${dateLit(f.to)}'`);
  if (f.subs.length) clauses.push(`SubAccountId IN (${quoteList(f.subs)})`);
  return clauses.join(' AND ');
}

function buildDailyTrendQuery(f: GlobalFilters, stackBy: StackBy): string {
  const cutoff = dailyGoldCutoff();
  const stack = dailyStackColumns(stackBy);
  const selects: string[] = [];

  if (shouldQuerySilverDaily(f, cutoff)) {
    selects.push(`
      SELECT ChargePeriodStart AS period, ${stack.silver} AS category, SUM(BilledCost) AS total
      FROM silver_focus_cost
      WHERE ${buildSilverDailyWhere(f, cutoff)}
      GROUP BY ChargePeriodStart, ${stack.silver}
    `);
  }

  if (shouldQueryGoldDaily(f, cutoff)) {
    selects.push(`
      SELECT charge_period_start AS period, ${stack.gold} AS category, SUM(billed_cost) AS total
      FROM daily_spend_fact
      WHERE ${buildGoldDailyWhere(f, cutoff)}
      GROUP BY charge_period_start, ${stack.gold}
    `);
  }

  if (selects.length === 0) {
    return `
      SELECT charge_period_start AS period, ${stack.gold} AS category, SUM(billed_cost) AS total
      FROM daily_spend_fact
      WHERE 1=0
      GROUP BY charge_period_start, ${stack.gold}
    `;
  }

  return `
    ${selects.join('\n    UNION ALL\n')}
    ORDER BY period
  `;
}

function buildMonthlyTrendQuery(f: GlobalFilters, stackBy: StackBy): string {
  const stackCol = monthlyStackColumn(stackBy);
  const subFilter = f.subs.length
    ? `AND sub_account_id IN (${f.subs.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const fromClause = f.from ? `AND billing_month >= '${dateLit(f.from)}'` : '';
  const toClause = f.to ? `AND billing_month <= '${dateLit(f.to)}'` : '';
  const cur = f.cur.replace(/'/g, "''");

  return `
    SELECT billing_month AS period, ${stackCol} AS category, SUM(billed_cost) AS total
    FROM monthly_spend_fact
    WHERE billing_currency = '${cur}' ${subFilter} ${fromClause} ${toClause}
    GROUP BY billing_month, ${stackCol}
    ORDER BY billing_month
  `;
}

export async function getTrendSeries(
  f: GlobalFilters,
  granularity: Granularity,
  stackBy: StackBy,
): Promise<{ rows: TrendRow[]; categories: string[] }> {
  if (isFakeMode()) {
    const daily = fakeDailySpend(granularity === 'month' ? 365 : 90);
    const rows = daily.map((r) => ({
      period: new Date(r.charge_period_start).toISOString().slice(0, 10),
      category: (r as unknown as Record<string, unknown>)[stackBy] as string,
      total: r.total_billed,
    }));
    const grouped = pivotToStacked(rows);
    const categories = Array.from(new Set(rows.map((r) => r.category))).slice(0, 8);
    return { rows: grouped, categories };
  }

  const query =
    granularity === 'month' ? buildMonthlyTrendQuery(f, stackBy) : buildDailyTrendQuery(f, stackBy);
  const rows = await fabricQuery<RawTrendRow>(query);

  const normalizedRows = rows.map((r) => ({
    period: new Date(r.period).toISOString().slice(0, 10),
    category: r.category ?? 'Uncategorized',
    total: Number(r.total),
  }));

  const grouped = pivotToStacked(normalizedRows);
  const categories = Array.from(new Set(normalizedRows.map((r) => r.category))).slice(0, 8);
  return { rows: grouped, categories };
}
```

- [ ] **Step 4: Run the tests and verify green**

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run tests/unit/trends-query.test.ts
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
cd /Users/juanperez/FinAiOps
git add apps/web/src/server/services/trends.ts apps/web/tests/unit/trends-query.test.ts
git commit -m "fix(trends): use silver fallback for older daily ranges"
```

---

## Task 4: Remove the stale v_focus_cost view from the SQL guard

**Files:**

- Modify: `/Users/juanperez/FinAiOps/apps/web/src/lib/sql-guard/index.ts`
- Modify: `/Users/juanperez/FinAiOps/apps/web/tests/unit/sql-guard.test.ts`

- [ ] **Step 1: Write the failing SQL guard tests**

Replace `/Users/juanperez/FinAiOps/apps/web/tests/unit/sql-guard.test.ts` with:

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
      guardSql("SELECT 1 FROM monthly_spend_fact; EXEC xp_cmdshell 'whoami'", {
        target: 'fabric',
      }),
    ).toMatchObject({ ok: false });
  });

  it('rejects the removed v_focus_cost view', () => {
    expect(guardSql('SELECT TOP 10 * FROM v_focus_cost', { target: 'fabric' })).toMatchObject({
      ok: false,
    });
  });

  it('accepts valid SELECT and injects TOP for fabric', () => {
    const r = guardSql('SELECT service_name FROM monthly_spend_fact', { target: 'fabric' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.sql).toMatch(/SELECT TOP/);
  });

  it('accepts monthly_carbon_per_spend as a current Fabric gold table', () => {
    const r = guardSql('SELECT billing_month FROM monthly_carbon_per_spend', {
      target: 'fabric',
    });
    expect(r.ok).toBe(true);
  });

  it('accepts valid SELECT and injects LIMIT for app', () => {
    const r = guardSql('SELECT name FROM dashboards', { target: 'app' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.sql).toMatch(/LIMIT/);
  });
});
```

- [ ] **Step 2: Run the failing test and verify red**

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run tests/unit/sql-guard.test.ts
```

Expected red before the fix: `SELECT TOP 10 * FROM v_focus_cost` is accepted because the stale view is still whitelisted.

- [ ] **Step 3: Fix the Fabric whitelist**

Replace `/Users/juanperez/FinAiOps/apps/web/src/lib/sql-guard/index.ts` with:

```typescript
import { Parser } from 'node-sql-parser';

const FABRIC_WHITELIST = new Set([
  'silver_focus_cost',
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

export type GuardTarget = 'fabric' | 'app';

export interface GuardOptions {
  target: GuardTarget;
  maxRows?: number;
}

export type GuardResult = { ok: true; sql: string } | { ok: false; reason: string };

export function guardSql(sql: string, opts: GuardOptions): GuardResult {
  const lower = sql.toLowerCase();
  for (const kw of FORBIDDEN_KEYWORDS) {
    if (lower.includes(kw)) return { ok: false, reason: `Forbidden keyword: ${kw.trim()}` };
  }

  const parser = new Parser();
  let ast;
  try {
    ast = parser.astify(sql, {
      database: opts.target === 'fabric' ? 'transactsql' : 'postgresql',
    });
  } catch (e) {
    return { ok: false, reason: `Parse error: ${(e as Error).message}` };
  }

  const stmts = Array.isArray(ast) ? ast : [ast];
  for (const stmt of stmts) {
    const type = (stmt as { type?: string }).type;
    if (type !== 'select') return { ok: false, reason: `Only SELECT allowed (got ${type})` };
  }

  const tablesSeen = collectTables(ast);
  const whitelist = opts.target === 'fabric' ? FABRIC_WHITELIST : APP_WHITELIST;
  for (const t of tablesSeen) {
    if (!whitelist.has(t.toLowerCase())) {
      return { ok: false, reason: `Table not allowed: ${t}` };
    }
  }

  const maxRows = opts.maxRows ?? 100_000;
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
  const visit = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      n.forEach(visit);
      return;
    }
    const obj = n as Record<string, unknown>;
    if (typeof obj.table === 'string') tables.push(obj.table);
    for (const k of Object.keys(obj)) visit(obj[k]);
  };
  visit(ast);
  return tables;
}
```

- [ ] **Step 4: Run the tests and verify green**

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run tests/unit/sql-guard.test.ts
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
cd /Users/juanperez/FinAiOps
git add apps/web/src/lib/sql-guard/index.ts apps/web/tests/unit/sql-guard.test.ts
git commit -m "fix(sql-guard): remove stale FOCUS compatibility view"
```

---

## Final Verification After All Tasks

Run these commands after Task 4 and before handoff:

```bash
cd /Users/juanperez/FinAiOps/apps/web
pnpm vitest run
npx tsc --noEmit
```

Expected result: all Vitest unit tests pass and TypeScript exits 0.

Do not push commits or tags.

---

## Self-Review

**Spec coverage:** The plan covers every audit checklist area: schema prompt accuracy, Fabric query layer, type/query shape review, SQL guard, tests parity, carbon cardinality, and sanity review of commits `48cb031`, `d91e277`, and `0919f8f`.

**Placeholder scan:** The plan uses concrete paths, exact commands, complete TypeScript code blocks, and explicit commit messages. It contains no unresolved placeholders or copy-forward instructions.

**Type consistency:** New code keeps gold columns snake_case, silver columns PascalCase, app display aliases local to the app layer, and strict TypeScript verification through `npx tsc --noEmit` in every task.

**Task count:** 4
