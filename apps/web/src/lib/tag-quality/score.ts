import type { ScoreInput, ScoreWeights } from './types';

export const DEFAULT_WEIGHTS: ScoreWeights = {
  coverage: 30,
  consistency: 20,
  specificity: 10,
  completeness: 15,
  sprawl: 10,
  naming: 10,
  drift: 5,
};

export function computeScore(input: ScoreInput, weights: ScoreWeights = DEFAULT_WEIGHTS): number {
  const norm = (raw: number, max: number) => Math.max(0, 100 - (raw / max) * 100);
  const parts = [
    input.coveragePct * (weights.coverage / 100),
    norm(input.consistencyVariations, 30) * (weights.consistency / 100),
    norm(input.specificityIssues, 50) * (weights.specificity / 100),
    input.completenessRate * (weights.completeness / 100),
    norm(input.sprawlAlerts, 5) * (weights.sprawl / 100),
    norm(input.namingViolations, 100) * (weights.naming / 100),
    norm(input.driftEvents, 50) * (weights.drift / 100),
  ];
  return Math.round(parts.reduce((a, b) => a + b, 0));
}
