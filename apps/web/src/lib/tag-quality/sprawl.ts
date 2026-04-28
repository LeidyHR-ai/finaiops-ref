import type { SprawlAlert } from './types';

export interface SprawlInput {
  tagKey: string;
  values: Array<{ tag_value: string; cost: number }>;
  threshold?: number;
}

export function checkSprawl(input: SprawlInput): SprawlAlert | null {
  const threshold = input.threshold ?? 50;
  if (input.values.length <= threshold) return null;
  const sorted = [...input.values].sort((a, b) => Number(b.cost) - Number(a.cost));
  const top10 = sorted.slice(0, 10).reduce((a, b) => a + Number(b.cost), 0);
  const total = sorted.reduce((a, b) => a + Number(b.cost), 0);
  return {
    tagKey: input.tagKey,
    uniqueValues: input.values.length,
    threshold,
    topConcentration: { top10Cost: top10, totalCost: total },
  };
}
