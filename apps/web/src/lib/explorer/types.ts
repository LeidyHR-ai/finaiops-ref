export type Granularity = 'day' | 'week' | 'month';
export type Metric = 'EffectiveCost' | 'BilledCost';
export type GoldTable =
  | 'daily_spend_fact'
  | 'monthly_spend_fact'
  | 'monthly_spend_by_tag'
  | 'daily_spend_by_tag';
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
  // When true, the column is hidden from the main groupBy dropdown and only
  // shown under the "Avanzado" section. Filter popover still lists it.
  isAdvanced?: boolean;
  // When true, the column is hidden from the filter popover (eg. when scope
  // already covers it via PageControlBar). Still available as groupBy.
  nonFilterableInPopover?: boolean;
  /**
   * Optional display label for UI. When set, the popover, group-by selector
   * and filter chips show this instead of the raw SQL column name. The SQL
   * column on the wire is still `name`.
   */
  label?: string;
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
