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
  {
    name: 'BillingAccountId',
    kind: 'categorical',
    group: 'identity',
    goldTable: null,
    isAdvanced: true,
  },
  { name: 'BillingAccountName', kind: 'categorical', group: 'identity', goldTable: null },
  {
    name: 'SubAccountId',
    kind: 'categorical',
    group: 'identity',
    goldTable: 'daily_spend_fact',
    isAdvanced: true,
  },
  // SubAccountName: groupBy sí, filter no (subs scope vive en PageControlBar).
  {
    name: 'SubAccountName',
    kind: 'categorical',
    group: 'identity',
    goldTable: null,
    nonFilterableInPopover: true,
  },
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
  {
    name: 'RegionId',
    kind: 'categorical',
    group: 'service_region',
    goldTable: 'daily_spend_fact',
    isAdvanced: true,
  },
  { name: 'RegionName', kind: 'categorical', group: 'service_region', goldTable: null },
  { name: 'AvailabilityZone', kind: 'categorical', group: 'service_region', goldTable: null },
  // Resource
  { name: 'ResourceId', kind: 'categorical', group: 'resource', goldTable: null, isAdvanced: true },
  {
    name: 'ResourceName',
    kind: 'categorical',
    group: 'resource',
    goldTable: null,
    isAdvanced: true,
  },
  { name: 'ResourceType', kind: 'categorical', group: 'resource', goldTable: null },
  // Charge
  { name: 'ChargeCategory', kind: 'categorical', group: 'charge', goldTable: 'daily_spend_fact' },
  { name: 'ChargeClass', kind: 'categorical', group: 'charge', goldTable: null, isAdvanced: true },
  {
    name: 'ChargeDescription',
    kind: 'categorical',
    group: 'charge',
    goldTable: null,
    isAdvanced: true,
  },
  { name: 'ChargeFrequency', kind: 'categorical', group: 'charge', goldTable: null },
  // Pricing / unit
  { name: 'PricingCategory', kind: 'categorical', group: 'pricing', goldTable: null },
  { name: 'PricingUnit', kind: 'categorical', group: 'unit', goldTable: null },
  { name: 'ConsumedUnit', kind: 'categorical', group: 'unit', goldTable: null, isAdvanced: true },
  // Currency
  {
    name: 'BillingCurrency',
    kind: 'categorical',
    group: 'currency',
    goldTable: 'daily_spend_fact',
    isAdvanced: true,
  },
  // Invoice / provider
  { name: 'InvoiceIssuerName', kind: 'categorical', group: 'invoice_provider', goldTable: null },
  { name: 'ProviderName', kind: 'categorical', group: 'invoice_provider', goldTable: null },
  { name: 'PublisherName', kind: 'categorical', group: 'invoice_provider', goldTable: null },
  // Commitment
  { name: 'CommitmentDiscountCategory', kind: 'categorical', group: 'commitment', goldTable: null },
  {
    name: 'CommitmentDiscountId',
    kind: 'categorical',
    group: 'commitment',
    goldTable: null,
    isAdvanced: true,
  },
  { name: 'CommitmentDiscountName', kind: 'categorical', group: 'commitment', goldTable: null },
  { name: 'CommitmentDiscountStatus', kind: 'categorical', group: 'commitment', goldTable: null },
  { name: 'CommitmentDiscountType', kind: 'categorical', group: 'commitment', goldTable: null },
  // SKU
  { name: 'SkuId', kind: 'categorical', group: 'sku', goldTable: null, isAdvanced: true },
  { name: 'SkuPriceId', kind: 'categorical', group: 'sku', goldTable: null, isAdvanced: true },
  // Tags — viven en monthly_spend_by_tag (full history) y daily_spend_by_tag
  // (rolling 35 días, deployed 2026-05-16). FOCUS Tags es MapType; el pipeline
  // las explota en (tag_key, tag_value), que el Explorer trata como dos
  // dimensiones independientes. Combinaciones útiles:
  //   - filter tag_key='Application_Service' + groupBy tag_value → costo por app
  //   - groupBy tag_key → costo por tipo de tag (mix de Application_Service,
  //     Project, Client, etc.)
  //   - filter tag_key='_untagged_' → solo costos sin tag
  {
    name: 'tag_key',
    label: 'Tag — Dimensión',
    kind: 'categorical',
    group: 'tags',
    goldTable: 'monthly_spend_by_tag',
  },
  {
    name: 'tag_value',
    label: 'Tag — Valor',
    kind: 'categorical',
    group: 'tags',
    goldTable: 'monthly_spend_by_tag',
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
// the "strict FOCUS 1.0r2" rule.
//
// Policy (2026-05-15): expose dimensions that are useful filters AND have
// non-trivial cardinality. Skip metrics/numeric (those go in queries, not
// filters) and CSP-only fields (always null for TI724). See docs/STATE.md
// for the full policy and `verify-silver-schema.ts` for the source list.
export const AZURE_EXTENSIONS: FocusColumn[] = [
  // Resource hierarchy
  {
    name: 'x_ResourceGroupName',
    label: 'ResourceGroup',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
  },
  {
    name: 'x_ResourceType',
    label: 'ResourceType (x_)',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  // Billing structure (Azure enterprise tenants — billing account → profile → invoice section)
  {
    name: 'x_BillingAccountName',
    label: 'BillingAccount (x_)',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  {
    name: 'x_BillingProfileName',
    label: 'BillingProfile',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  {
    name: 'x_InvoiceSectionName',
    label: 'InvoiceSection',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  // Account / ownership
  {
    name: 'x_AccountName',
    label: 'Account',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  {
    name: 'x_AccountOwnerId',
    label: 'AccountOwner',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  // Chargeback / cost allocation (when Fase 1 introduces internal allocation)
  {
    name: 'x_CostCenter',
    label: 'CostCenter',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  {
    name: 'x_CostAllocationRuleName',
    label: 'CostAllocationRule',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  // SKU tier-level detail (FOCUS SkuId is per-meter; these are coarser groupings)
  {
    name: 'x_SkuMeterCategory',
    label: 'SkuMeterCategory',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
  },
  {
    name: 'x_SkuTier',
    label: 'SkuTier',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
  },
  {
    name: 'x_SkuServiceFamily',
    label: 'SkuServiceFamily',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  {
    name: 'x_SkuRegion',
    label: 'SkuRegion',
    kind: 'categorical',
    group: 'azure_extension',
    goldTable: null,
    isExtension: true,
    isAdvanced: true,
  },
  // Publisher metadata (Microsoft vs marketplace ISVs)
  {
    name: 'x_PublisherCategory',
    label: 'PublisherCategory',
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

// What the filter popover actually shows: all 46 columns, no curation.
// (Filter still allows any dimension — a user may want to filter by a high-
// cardinality column if they know the exact value.)
export const FILTERABLE_DIMENSIONS: FocusColumn[] = [
  ...CATEGORICAL_COLUMNS,
  ...AZURE_EXTENSIONS.filter((c) => c.kind === 'categorical'),
];

// What the "Agrupar por" dropdown shows in the main section: the 24 cols
// that are useful as a groupBy (curated 2026-05-17 — see STATE.md).
export const MAIN_GROUPBY_DIMENSIONS: FocusColumn[] = FILTERABLE_DIMENSIONS.filter(
  (c) => !c.isAdvanced,
);

// What the "Avanzado" subsection of the groupBy shows: the 22 cols that are
// either redundant, high-cardinality, or rarely useful as a groupBy but still
// need to be accessible (advanced users).
export const ADVANCED_GROUPBY_DIMENSIONS: FocusColumn[] = FILTERABLE_DIMENSIONS.filter(
  (c) => c.isAdvanced === true,
);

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
