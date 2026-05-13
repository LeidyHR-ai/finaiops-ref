export type Granularity = 'day' | 'week' | 'month';
export type Metric = 'EffectiveCost' | 'BilledCost';
export type GoldTable = 'daily_spend_fact' | 'monthly_spend_fact' | 'monthly_spend_by_tag';
export type QueryTable = GoldTable | 'silver_focus_cost';

export interface FocusColumn {
  name: string;
  kind: 'time' | 'metric' | 'categorical' | 'numeric';
  group:
    | 'identity'
    | 'service_region'
    | 'resource'
    | 'charge'
    | 'pricing'
    | 'currency'
    | 'invoice_provider'
    | 'commitment'
    | 'sku'
    | 'tags'
    | 'period'
    | 'cost'
    | 'unit'
    | 'azure_extension';
  goldTable: GoldTable | null;
  monthlyOnly?: boolean;
  isExtension?: boolean;
}

export interface ExplorerFilter {
  column: string;
  values: string[];
}

export interface ExplorerQuery {
  from: Date;
  to: Date;
  granularity: Granularity;
  metric: Metric;
  groupBy: string | null;
  filters: ExplorerFilter[];
}

export interface ExplorerRow {
  period: string;
  category: string | null;
  total: number;
}

export interface ExplorerResult {
  rows: ExplorerRow[];
  categories: string[];
  tableUsed: QueryTable;
  truncated: boolean;
}
