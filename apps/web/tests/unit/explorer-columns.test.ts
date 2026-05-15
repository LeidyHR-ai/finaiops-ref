import { describe, expect, it } from 'vitest';
import {
  FOCUS_COLUMNS,
  CATEGORICAL_COLUMNS,
  METRIC_COLUMNS,
  TIME_COLUMNS,
  NUMERIC_NON_FILTER,
  AZURE_EXTENSIONS,
  FILTERABLE_DIMENSIONS,
  FORBIDDEN_COLUMNS,
  isFocusColumn,
} from '@/lib/explorer/focus-columns';

describe('FOCUS 1.0r2 column catalog', () => {
  it('lists 43 FOCUS 1.0r2 official columns + 14 documented Azure extensions', () => {
    expect(FOCUS_COLUMNS).toHaveLength(57);
    expect(FOCUS_COLUMNS.filter((c) => !c.isExtension)).toHaveLength(43);
    expect(FOCUS_COLUMNS.filter((c) => c.isExtension)).toHaveLength(14);
  });

  it('AZURE_EXTENSIONS lists 14 entries including x_ResourceGroupName', () => {
    expect(AZURE_EXTENSIONS).toHaveLength(14);
    const names = AZURE_EXTENSIONS.map((c) => c.name);
    expect(names).toContain('x_ResourceGroupName');
    expect(names).toContain('x_ResourceType');
    expect(names).toContain('x_CostCenter');
    expect(names).toContain('x_SkuTier');
    for (const c of AZURE_EXTENSIONS) {
      expect(c.isExtension).toBe(true);
      expect(c.group).toBe('azure_extension');
      expect(c.name.startsWith('x_')).toBe(true);
    }
  });

  it('FILTERABLE_DIMENSIONS includes both FOCUS categoricals and Azure extensions', () => {
    expect(FILTERABLE_DIMENSIONS).toHaveLength(45);
    expect(FILTERABLE_DIMENSIONS.find((c) => c.name === 'x_ResourceGroupName')).toBeDefined();
    expect(FILTERABLE_DIMENSIONS.find((c) => c.name === 'x_SkuTier')).toBeDefined();
  });

  it('partitions columns into 4 time, 4 metric, 31 categorical, 4 numeric-non-filter, 14 extensions', () => {
    expect(TIME_COLUMNS).toHaveLength(4);
    expect(METRIC_COLUMNS).toHaveLength(4);
    expect(CATEGORICAL_COLUMNS).toHaveLength(31);
    expect(NUMERIC_NON_FILTER).toHaveLength(4);
    expect(AZURE_EXTENSIONS).toHaveLength(14);
    expect(
      TIME_COLUMNS.length +
        METRIC_COLUMNS.length +
        CATEGORICAL_COLUMNS.length +
        NUMERIC_NON_FILTER.length +
        AZURE_EXTENSIONS.length,
    ).toBe(FOCUS_COLUMNS.length);
  });

  it('rejects post-1.0r2 columns (available in FOCUS 1.2) and non-exposed Azure extensions', () => {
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
