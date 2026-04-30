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
