import type { FocusColumn } from './types';

// Source of truth: FOCUS 1.0r2 official 43 columns.
// Chat schema (apps/web/src/lib/anthropic/prompts/schema.ts) has known drift —
// see "Deuda detectada" in docs/superpowers/specs/2026-05-12-explorer-design.md.

export const TIME_COLUMNS: FocusColumn[] = [
  { name: 'ChargePeriodStart', kind: 'time', group: 'period', goldTable: null },
  { name: 'ChargePeriodEnd', kind: 'time', group: 'period', goldTable: null },
  { name: 'BillingPeriodStart', kind: 'time', group: 'period', goldTable: null },
  { name: 'BillingPeriodEnd', kind: 'time', group: 'period', goldTable: null },
];

export const METRIC_COLUMNS: FocusColumn[] = [
  { name: 'BilledCost', kind: 'metric', group: 'cost', goldTable: 'daily_spend_fact' },
  { name: 'EffectiveCost', kind: 'metric', group: 'cost', goldTable: 'daily_spend_fact' },
  { name: 'ListCost', kind: 'metric', group: 'cost', goldTable: null },
  { name: 'ContractedCost', kind: 'metric', group: 'cost', goldTable: null },
];

export const CATEGORICAL_COLUMNS: FocusColumn[] = [
  // Identity
  { name: 'BillingAccountId', kind: 'categorical', group: 'identity', goldTable: null },
  { name: 'BillingAccountName', kind: 'categorical', group: 'identity', goldTable: null },
  { name: 'SubAccountId', kind: 'categorical', group: 'identity', goldTable: 'daily_spend_fact' },
  { name: 'SubAccountName', kind: 'categorical', group: 'identity', goldTable: null },
  // Service / region
  {
    name: 'ServiceName',
    kind: 'categorical',
    group: 'service_region',
    goldTable: 'daily_spend_fact',
  },
  {
    name: 'ServiceCategory',
    kind: 'categorical',
    group: 'service_region',
    goldTable: 'daily_spend_fact',
  },
  { name: 'RegionId', kind: 'categorical', group: 'service_region', goldTable: 'daily_spend_fact' },
  { name: 'RegionName', kind: 'categorical', group: 'service_region', goldTable: null },
  { name: 'AvailabilityZone', kind: 'categorical', group: 'service_region', goldTable: null },
  // Resource
  { name: 'ResourceId', kind: 'categorical', group: 'resource', goldTable: null },
  { name: 'ResourceName', kind: 'categorical', group: 'resource', goldTable: null },
  { name: 'ResourceType', kind: 'categorical', group: 'resource', goldTable: null },
  // Charge
  { name: 'ChargeCategory', kind: 'categorical', group: 'charge', goldTable: 'daily_spend_fact' },
  { name: 'ChargeClass', kind: 'categorical', group: 'charge', goldTable: null },
  { name: 'ChargeDescription', kind: 'categorical', group: 'charge', goldTable: null },
  { name: 'ChargeFrequency', kind: 'categorical', group: 'charge', goldTable: null },
  // Pricing / unit
  { name: 'PricingCategory', kind: 'categorical', group: 'pricing', goldTable: null },
  { name: 'PricingUnit', kind: 'categorical', group: 'unit', goldTable: null },
  { name: 'ConsumedUnit', kind: 'categorical', group: 'unit', goldTable: null },
  // Currency
  {
    name: 'BillingCurrency',
    kind: 'categorical',
    group: 'currency',
    goldTable: 'daily_spend_fact',
  },
  // Invoice / provider
  { name: 'InvoiceIssuerName', kind: 'categorical', group: 'invoice_provider', goldTable: null },
  { name: 'ProviderName', kind: 'categorical', group: 'invoice_provider', goldTable: null },
  { name: 'PublisherName', kind: 'categorical', group: 'invoice_provider', goldTable: null },
  // Commitment
  { name: 'CommitmentDiscountCategory', kind: 'categorical', group: 'commitment', goldTable: null },
  { name: 'CommitmentDiscountId', kind: 'categorical', group: 'commitment', goldTable: null },
  { name: 'CommitmentDiscountName', kind: 'categorical', group: 'commitment', goldTable: null },
  { name: 'CommitmentDiscountStatus', kind: 'categorical', group: 'commitment', goldTable: null },
  { name: 'CommitmentDiscountType', kind: 'categorical', group: 'commitment', goldTable: null },
  // SKU
  { name: 'SkuId', kind: 'categorical', group: 'sku', goldTable: null },
  { name: 'SkuPriceId', kind: 'categorical', group: 'sku', goldTable: null },
  // Tags — monthly only
  {
    name: 'Tags',
    kind: 'categorical',
    group: 'tags',
    goldTable: 'monthly_spend_by_tag',
    monthlyOnly: true,
  },
];

export const NUMERIC_NON_FILTER: FocusColumn[] = [
  { name: 'ListUnitPrice', kind: 'numeric', group: 'pricing', goldTable: null },
  { name: 'ContractedUnitPrice', kind: 'numeric', group: 'pricing', goldTable: null },
  { name: 'PricingQuantity', kind: 'numeric', group: 'pricing', goldTable: null },
  { name: 'ConsumedQuantity', kind: 'numeric', group: 'unit', goldTable: null },
];

// Azure-specific extensions to FOCUS that we deliberately expose because they
// represent operational dimensions critical to FinOps on Azure that FOCUS 1.0r2
// doesn't carry natively. Each entry here is a documented policy exception to
// the "strict FOCUS 1.0r2" rule — keep the list MINIMAL.
//
// x_ResourceGroupName: Azure's resource group is embedded as a path segment
// inside ResourceId. Exposing the discrete column lets users group/filter by RG
// directly instead of doing substring matches on the full ARM path.
export const AZURE_EXTENSIONS: FocusColumn[] = [
  {
    name: 'x_ResourceGroupName',
    label: 'ResourceGroup',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
  },
];

export const FOCUS_COLUMNS: FocusColumn[] = [
  ...TIME_COLUMNS,
  ...METRIC_COLUMNS,
  ...CATEGORICAL_COLUMNS,
  ...NUMERIC_NON_FILTER,
  ...AZURE_EXTENSIONS,
];

// What the UI (filter popover, "group by" selector) actually shows.
// = CATEGORICAL_COLUMNS + any categorical Azure extensions.
export const FILTERABLE_DIMENSIONS: FocusColumn[] = [
  ...CATEGORICAL_COLUMNS,
  ...AZURE_EXTENSIONS.filter((c) => c.kind === 'categorical'),
];

const FOCUS_NAMES = new Set(FOCUS_COLUMNS.map((c) => c.name));

// Columns NOT exposed today. Mix of post-1.0r2 FOCUS additions (will land
// when we migrate to FOCUS 1.2 — see roadmap) and Azure-only extensions we
// chose not to expose. x_ResourceGroupName is the single approved extension;
// any new addition needs explicit policy justification in STATE.md.
export const FORBIDDEN_COLUMNS = [
  // Introduced in FOCUS 1.1, present in 1.2. Will become available when we
  // migrate to FOCUS 1.2 (sesión propia futura).
  'InvoiceId',
  'PublisherType',
  'PricingCurrency',
  'ServiceProviderName',
  'HostProviderName',
  // Invented — not in any FOCUS version.
  'ChargeSubcategory',
  // Azure extensions: real in silver, not standard FOCUS, deliberately not
  // exposed (the one exception is x_ResourceGroupName in AZURE_EXTENSIONS).
  'MarketplacePublisher',
  'MarketplaceOffer',
  'CapacityReservationId',
  'CapacityReservationStatus',
] as const;

export function isFocusColumn(name: string): boolean {
  return FOCUS_NAMES.has(name);
}

export function findColumn(name: string): FocusColumn | undefined {
  return FOCUS_COLUMNS.find((c) => c.name === name);
}
