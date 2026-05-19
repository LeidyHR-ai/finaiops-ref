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
- Tags (MapType; NOT queryable from T-SQL — use Tags_json or monthly_spend_by_tag)
- Tags_json (NVARCHAR(MAX); JSON serialization of Tags. Queryable from T-SQL via JSON_VALUE. Ej: JSON_VALUE(Tags_json, '$.Application_Service') = 'AI-Testing'. Para detectar recursos sin tag: Tags_json IS NULL OR Tags_json = '{}' OR Tags_json = 'null')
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
Granularity: one row per month x subaccount x billing_currency x tag_key x tag_value, full history.
- Keys: billing_month (date, primer día del mes), sub_account_id, billing_currency, tag_key, tag_value
- Metrics: billed_cost (decimal), effective_cost (decimal), resource_count (int)
- Untagged bucket: rows with **tag_key = '_untagged_'** and tag_value = '' (empty string). NEVER use tag_value = '_untagged_' as filter — that always returns 0. To compute untagged cost: WHERE tag_key = '_untagged_'. To compute coverage for a specific tag_key X: WHERE tag_key IN (X, '_untagged_') and split with CASE WHEN tag_key = '_untagged_'.
- Canonical "application" tag_key in TI724 prod: 'Application_Service' (NOT 'Application').
This table has tag grain only. Join or compare to monthly_spend_fact only at compatible grains.

## daily_spend_by_tag
Granularity: one row per day x subaccount x billing_currency x tag_key x tag_value. **Rolling 35-day window** (matching daily_spend_fact retention).
- Keys: charge_period_start (date, día — NOT billing_month), sub_account_id, billing_currency, tag_key, tag_value
- Metrics: billed_cost (decimal), effective_cost (decimal), resource_count (int)
- Same untagged bucket convention as monthly_spend_by_tag: tag_key = '_untagged_', tag_value = ''.
- For history >35 days, fall back to monthly_spend_by_tag.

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
