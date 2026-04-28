export interface CoverageResult {
  tagKey: string;
  byCost: number;
  byResources: number;
  taggedCost: number;
  untaggedCost: number;
  byService: Array<{ service_category: string; coveragePct: number; untaggedCost: number }>;
}

export interface SpecificityFinding {
  tag_value: string;
  reason: 'placeholder' | 'too_generic' | 'guid' | 'single_char' | 'numeric_only';
  resources: number;
  cost: number;
}

export interface SprawlAlert {
  tagKey: string;
  uniqueValues: number;
  threshold: number;
  topConcentration: { top10Cost: number; totalCost: number };
}

export interface NamingViolation {
  tag_key: string;
  tag_value: string;
  pattern: string;
  cost: number;
}

export interface ScoreInput {
  coveragePct: number;
  consistencyVariations: number;
  specificityIssues: number;
  completenessRate: number;
  sprawlAlerts: number;
  namingViolations: number;
  driftEvents: number;
}

export interface ScoreWeights {
  coverage: number;
  consistency: number;
  specificity: number;
  completeness: number;
  sprawl: number;
  naming: number;
  drift: number;
}
