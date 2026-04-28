/**
 * Algorithmic pre-clustering for tag-value consistency analysis.
 * Detects case mismatches, separator variations, and short typos using
 * normalized Levenshtein. False positives (e.g. client-a vs client-b)
 * are filtered later by the LLM step.
 */

export interface ClusterMember {
  value: string;
  resources: number;
  cost: number;
}

export interface PreCluster {
  members: ClusterMember[];
}

export function normalize(s: string): string {
  return s.toLowerCase().replace(/[\s\-_.]+/g, '');
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i]![j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1]![j - 1]!
          : 1 + Math.min(dp[i - 1]![j]!, dp[i]![j - 1]!, dp[i - 1]![j - 1]!);
    }
  }
  return dp[m]![n]!;
}

export function similarity(a: string, b: string): number {
  if (normalize(a) === normalize(b)) return 1.0;
  const dist = levenshtein(a, b);
  const max = Math.max(a.length, b.length);
  return max === 0 ? 0 : 1 - dist / max;
}

export function preCluster(values: ClusterMember[], threshold = 0.75): PreCluster[] {
  const remaining = [...values];
  const clusters: PreCluster[] = [];
  while (remaining.length > 0) {
    const seed = remaining.shift()!;
    const cluster: PreCluster = { members: [seed] };
    for (let i = remaining.length - 1; i >= 0; i--) {
      const candidate = remaining[i]!;
      const sim = Math.max(...cluster.members.map((m) => similarity(m.value, candidate.value)));
      if (sim >= threshold) {
        cluster.members.push(candidate);
        remaining.splice(i, 1);
      }
    }
    if (cluster.members.length > 1) clusters.push(cluster);
  }
  return clusters;
}
