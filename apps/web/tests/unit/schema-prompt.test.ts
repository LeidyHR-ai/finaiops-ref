import { describe, it, expect } from 'vitest';
import { FOCUS_SCHEMA_PROMPT } from '../../src/lib/anthropic/prompts/schema';

describe('FOCUS_SCHEMA_PROMPT', () => {
  it('should not reference baseline_30d (wrong column name — actual is rolling_30d_avg)', () => {
    expect(FOCUS_SCHEMA_PROMPT).not.toContain('baseline_30d');
  });

  it('should not reference baseline_90d (wrong column name — actual is rolling_90d_avg)', () => {
    expect(FOCUS_SCHEMA_PROMPT).not.toContain('baseline_90d');
  });

  it('should reference the correct rolling_30d_avg column name', () => {
    expect(FOCUS_SCHEMA_PROMPT).toContain('rolling_30d_avg');
  });

  it('should document service_category on daily_spend_fact', () => {
    expect(FOCUS_SCHEMA_PROMPT).toContain('service_category');
  });

  it('silver_focus_cost should document PascalCase columns after Phase 1 refactor', () => {
    expect(FOCUS_SCHEMA_PROMPT).toContain('ChargePeriodStart');
    expect(FOCUS_SCHEMA_PROMPT).toContain('SubAccountId');
    expect(FOCUS_SCHEMA_PROMPT).toContain('BilledCost');
  });
});
