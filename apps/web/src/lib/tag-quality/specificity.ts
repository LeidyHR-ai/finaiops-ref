import type { SpecificityFinding } from './types';

const PLACEHOLDER_PATTERNS = [
  /^tbd$/i,
  /^test$/i,
  /^null$/i,
  /^na$/i,
  /^none$/i,
  /^temp$/i,
  /^xxx+$/i,
  /^todo$/i,
  /^placeholder$/i,
];
const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SpecificityCandidate {
  tag_value: string;
  resources: number;
  cost: number;
}

export function classifySpecificity(values: SpecificityCandidate[]): SpecificityFinding[] {
  const issues: SpecificityFinding[] = [];
  for (const v of values) {
    let reason: SpecificityFinding['reason'] | null = null;
    if (PLACEHOLDER_PATTERNS.some((p) => p.test(v.tag_value))) reason = 'placeholder';
    else if (GUID_REGEX.test(v.tag_value)) reason = 'guid';
    else if (v.tag_value.length === 1) reason = 'single_char';
    else if (/^\d+$/.test(v.tag_value)) reason = 'numeric_only';
    if (reason) {
      issues.push({
        tag_value: v.tag_value,
        reason,
        resources: v.resources,
        cost: Number(v.cost),
      });
    }
  }
  return issues.sort((a, b) => b.cost - a.cost);
}
