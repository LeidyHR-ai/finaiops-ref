export const FOCUS_SCHEMA_PROMPT = `You have access to the following SQL Server tables in the FOCUS data layer (Microsoft Fabric, read-only):

## silver_focus_cost (granularity: one row per cost line)
- charge_period_start (date), charge_period_end (date)
- sub_account_id (string), sub_account_name (string)
- service_name (string), service_category (string), region (string)
- resource_id (string), resource_name (string), resource_group (string)
- billed_cost (decimal), effective_cost (decimal), list_cost (decimal), pricing_quantity (decimal)
- billing_currency (string), pricing_currency (string)
- charge_category (string: 'Usage' | 'Tax' | 'Credit' | 'Adjustment')
- tags (MapType — NOT queryable from T-SQL; use monthly_spend_by_tag for tag analysis)

## daily_spend_fact (one row per day × sub × region × service × charge_category × currency)
- charge_period_start (date), sub_account_id, sub_account_name
- service_name, service_category, region, charge_category, billing_currency
- billed_cost (decimal), effective_cost (decimal)

## monthly_spend_fact (mes × sub × servicio × service_category × charge_category × moneda)
- Same shape as daily but charge_period_start is the first of the month.

## monthly_spend_by_tag (mes × tag explosion; includes bucket '_untagged_')
- charge_period_start, sub_account_id, sub_account_name
- service_category, service_name
- tag_key, tag_value (literal '_untagged_' if no tag)
- billed_cost, resource_count

## daily_anomaly_baseline (anomaly detection results)
- charge_period_start, sub_account_id, sub_account_name, service_name
- billed_cost, baseline_30d, baseline_90d
- z_score (decimal, signed), is_anomaly (bit)

## monthly_commitment, monthly_marketplace, monthly_invoice, monthly_unit_cost, monthly_savings_rate, monthly_carbon_per_spend
(Used in Fase 1 dashboards — available but lower priority.)

## Conventions
- snake_case throughout. PascalCase available via view v_focus_cost.
- Multi-subscription: 3 subs (FinOps, 12K, CLIENTES-PRODUCCION) in same tables. Use sub_account_id to discriminate.
- Multi-currency: filter by billing_currency or convert before crossing.
- Tags: querying tags map directly is not possible from T-SQL. Use monthly_spend_by_tag for any tag analysis.

## Allowed query patterns
- SELECT, WITH, JOIN, WHERE, GROUP BY, ORDER BY, LIMIT (TOP N).
- No DDL, no UDFs, no OPENROWSET. Only SELECT statements.
- Always include date range filters when reasonable to avoid full scans.
`;
