export const FOCUS_SCHEMA_PROMPT = `You have access to the following SQL Server tables in the FOCUS data layer (Microsoft Fabric, read-only):

## silver_focus_cost (granularity: one row per cost line — full history, all Azure charges)
- ChargePeriodStart (date), ChargePeriodEnd (date)
- SubAccountId (string), SubAccountName (string)
- ServiceName (string), ServiceCategory (string), RegionId (string), RegionName (string)
- ResourceId (string), ResourceName (string), ResourceType (string)
- BilledCost (decimal), EffectiveCost (decimal), ListCost (decimal), PricingQuantity (decimal)
- BillingCurrency (string), PricingCurrency (string)
- ChargeCategory (string: 'Usage' | 'Tax' | 'Credit' | 'Adjustment')
- Tags (MapType — NOT queryable from T-SQL; use monthly_spend_by_tag for tag analysis)

## daily_spend_fact (one row per day × sub × region × service × service_category × charge_category × currency — last 35 days only)
- charge_period_start (date), sub_account_id, region_id
- service_name, service_category, charge_category, billing_currency
- billed_cost (decimal), effective_cost (decimal)
NOTE: for historical daily data beyond 35 days, query silver_focus_cost directly using PascalCase columns.

## monthly_spend_fact (one row per month × sub × service × service_category × charge_category × currency)
- billing_month (date, first of month), sub_account_id, service_name, service_category
- charge_category, billing_currency, pricing_currency
- billed_cost (decimal), effective_cost (decimal)

## monthly_spend_by_tag (one row per month × sub × currency × tag_key × tag_value; '_untagged_' bucket for untagged resources)
- billing_month (date), sub_account_id, billing_currency
- tag_key, tag_value (literal '_untagged_' when no tag present)
- billed_cost (decimal), effective_cost (decimal), resource_count (int)

## daily_anomaly_baseline (rolling z-score anomaly detection results)
- charge_period_start (date), sub_account_id, service_name, region_id
- effective_cost (decimal)
- rolling_30d_avg (decimal), rolling_30d_stddev (decimal), rolling_90d_avg (decimal)
- z_score (decimal, signed — positive means spike, negative means drop)
- anomaly_method (string: 'z_score' | 'absolute_or_percent_deviation' | 'insufficient_history')
- is_anomaly (bit: 1 when anomaly detected)

## monthly_commitment, monthly_marketplace, monthly_invoice, monthly_unit_cost, monthly_savings_rate
(Available for advanced queries — lower priority for standard dashboards.)

## Conventions
- gold tables (daily_spend_fact, monthly_*, daily_anomaly_baseline): snake_case columns
- silver_focus_cost: PascalCase columns (FOCUS standard — BilledCost, ChargePeriodStart, etc.)
- Multi-subscription: 3 subs (FinOps, 12K, CLIENTES-PRODUCCION) in the same tables. Always filter by sub_account_id when analyzing a single subscription.
- Multi-currency: always filter by billing_currency or convert before summing across currencies.
- Tags: querying Tags (MapType) directly is not possible from T-SQL. Use monthly_spend_by_tag for any tag-based analysis.

## Allowed query patterns
- SELECT, WITH, JOIN, WHERE, GROUP BY, ORDER BY, TOP N.
- No DDL, no UDFs, no OPENROWSET. Only SELECT statements.
- Always include date range filters to avoid full scans.
`;
