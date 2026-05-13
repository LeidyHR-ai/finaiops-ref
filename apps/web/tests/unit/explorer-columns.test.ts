import { describe, expect, it } from 'vitest';
import {
  FOCUS_COLUMNS,
  CATEGORICAL_COLUMNS,
  METRIC_COLUMNS,
  TIME_COLUMNS,
  NUMERIC_NON_FILTER,
  FORBIDDEN_COLUMNS,
  isFocusColumn,
} from '@/lib/explorer/focus-columns';

describe('FOCUS 1.0r2 column catalog', () => {
  it('lists exactly 43 official columns', () => {
    expect(FOCUS_COLUMNS).toHaveLength(43);
  });

  it('partitions columns into 4 time, 4 metric, 31 categorical, 4 numeric-non-filter', () => {
    expect(TIME_COLUMNS).toHaveLength(4);
    expect(METRIC_COLUMNS).toHaveLength(4);
    expect(CATEGORICAL_COLUMNS).toHaveLength(31);
    expect(NUMERIC_NON_FILTER).toHaveLength(4);
    const numericNonFilter = FOCUS_COLUMNS.filter(
      (c) =>
        !TIME_COLUMNS.some((t) => t.name === c.name) &&
        !METRIC_COLUMNS.some((m) => m.name === c.name) &&
        !CATEGORICAL_COLUMNS.some((d) => d.name === c.name),
    );
    expect(numericNonFilter).toHaveLength(4);
  });

  it('rejects FOCUS 1.1+ columns and Azure extensions', () => {
    for (const name of [
      'InvoiceId',
      'PublisherType',
      'PricingCurrency',
      'ChargeSubcategory',
      'MarketplacePublisher',
      'MarketplaceOffer',
      'CapacityReservationId',
      'CapacityReservationStatus',
      'ServiceProviderName',
    ]) {
      expect(isFocusColumn(name)).toBe(false);
      expect(FORBIDDEN_COLUMNS).toContain(name);
    }
  });

  it('every categorical column declares which gold table (if any) can serve it', () => {
    for (const col of CATEGORICAL_COLUMNS) {
      expect(['daily_spend_fact', 'monthly_spend_fact', 'monthly_spend_by_tag', null]).toContain(
        col.goldTable,
      );
    }
  });

  it('Tags column requires monthly granularity', () => {
    const tags = CATEGORICAL_COLUMNS.find((c) => c.name === 'Tags');
    expect(tags).toBeDefined();
    expect(tags?.monthlyOnly).toBe(true);
    expect(tags?.goldTable).toBe('monthly_spend_by_tag');
  });
});
