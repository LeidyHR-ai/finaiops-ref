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
