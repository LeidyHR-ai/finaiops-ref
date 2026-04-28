import type { NamingViolation } from './types';

export interface NamingInput {
  tagKey: string;
  regex: string;
  values: Array<{ tag_value: string; cost: number }>;
}

export function findNamingViolations(input: NamingInput): NamingViolation[] {
  let re: RegExp;
  try {
    re = new RegExp(input.regex);
  } catch {
    return [];
  }
  return input.values
    .filter((v) => !re.test(v.tag_value))
    .map((v) => ({
      tag_key: input.tagKey,
      tag_value: v.tag_value,
      pattern: input.regex,
      cost: Number(v.cost),
    }))
    .sort((a, b) => b.cost - a.cost);
}
