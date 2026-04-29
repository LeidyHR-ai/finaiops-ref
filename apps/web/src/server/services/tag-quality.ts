import { isFakeMode } from '@/lib/data/source';
import { fakeTagSpend } from '@/lib/data/fake-data';
import {
  getMonthlySpendByTag,
  getDistinctTagValues,
  getCoverageByService,
} from '@/lib/fabric/queries/tags';
import { computeScore } from '@/lib/tag-quality/score';
import { classifySpecificity } from '@/lib/tag-quality/specificity';
import { checkSprawl } from '@/lib/tag-quality/sprawl';
import { findNamingViolations } from '@/lib/tag-quality/naming';
import { preCluster, type PreCluster } from '@/lib/tag-quality/consistency-algo';
import type {
  CoverageResult,
  SpecificityFinding,
  SprawlAlert,
  NamingViolation,
} from '@/lib/tag-quality/types';
import type { GlobalFilters } from '@/lib/filters/global';

function firstOfMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function aggregateByTag(
  rows: Array<{ tag_value: string; total_cost: number; resource_count: number }>,
): Array<{ tag_value: string; total_cost: number; resource_count: number }> {
  const totals = new Map<
    string,
    { tag_value: string; total_cost: number; resource_count: number }
  >();
  for (const row of rows) {
    const current = totals.get(row.tag_value) ?? {
      tag_value: row.tag_value,
      total_cost: 0,
      resource_count: 0,
    };
    current.total_cost += Number(row.total_cost);
    current.resource_count += Number(row.resource_count);
    totals.set(row.tag_value, current);
  }
  return Array.from(totals.values());
}

export interface TagQualityOverview {
  score: number;
  coverage: CoverageResult;
  preClusters: PreCluster[];
  specificity: SpecificityFinding[];
  sprawl: SprawlAlert | null;
  naming: NamingViolation[];
  totalUntaggedCost: number;
  uniqueTagValues: number;
}

export async function getTagQualityOverview(
  tagKey: string,
  filters: GlobalFilters,
): Promise<TagQualityOverview> {
  const from = filters.from ?? firstOfMonth();
  const to = filters.to ?? new Date();

  let allTagSpend: Array<{ tag_value: string; total_cost: number; resource_count: number }>;
  let coverageByService: CoverageResult['byService'];

  if (isFakeMode()) {
    const fk = fakeTagSpend(tagKey);
    allTagSpend = fk.map((r) => ({
      tag_value: r.tag_value,
      total_cost: r.total_cost,
      resource_count: r.resource_count,
    }));
    coverageByService = [
      { service_category: 'Compute', coveragePct: 92, untaggedCost: 130 },
      { service_category: 'Storage', coveragePct: 64, untaggedCost: 540 },
      { service_category: 'Networking', coveragePct: 48, untaggedCost: 380 },
      { service_category: 'Containers', coveragePct: 88, untaggedCost: 90 },
      { service_category: 'Databases', coveragePct: 75, untaggedCost: 220 },
      { service_category: 'Monitoring', coveragePct: 30, untaggedCost: 120 },
    ];
  } else {
    const [byTag, byService] = await Promise.all([
      getMonthlySpendByTag({
        tagKey,
        from,
        to,
        subAccountIds: filters.subs,
        currency: filters.cur,
      }),
      getCoverageByService(tagKey, {
        from,
        to,
        subAccountIds: filters.subs,
        currency: filters.cur,
      }),
    ]);
    allTagSpend = aggregateByTag(byTag).map((r) => ({
      tag_value: r.tag_value,
      total_cost: Number(r.total_cost),
      resource_count: Number(r.resource_count),
    }));
    coverageByService = byService.map((s) => ({
      service_category: s.service_category,
      coveragePct: Number(s.coverage_pct),
      untaggedCost: Number(s.untagged_cost),
    }));
  }

  const tagged = allTagSpend
    .filter((r) => r.tag_value !== '_untagged_')
    .reduce((a, b) => a + b.total_cost, 0);
  const untagged = allTagSpend
    .filter((r) => r.tag_value === '_untagged_')
    .reduce((a, b) => a + b.total_cost, 0);
  const total = tagged + untagged;
  const taggedRes = allTagSpend
    .filter((r) => r.tag_value !== '_untagged_')
    .reduce((a, b) => a + b.resource_count, 0);
  const untaggedRes = allTagSpend
    .filter((r) => r.tag_value === '_untagged_')
    .reduce((a, b) => a + b.resource_count, 0);

  const coverage: CoverageResult = {
    tagKey,
    byCost: total === 0 ? 0 : (tagged / total) * 100,
    byResources: taggedRes + untaggedRes === 0 ? 0 : (taggedRes / (taggedRes + untaggedRes)) * 100,
    taggedCost: tagged,
    untaggedCost: untagged,
    byService: coverageByService,
  };

  const distinctValues = allTagSpend
    .filter((r) => r.tag_value !== '_untagged_')
    .map((r) => ({
      tag_value: r.tag_value,
      cost: r.total_cost,
      resources: r.resource_count,
    }));

  const preClusters = preCluster(
    distinctValues.map((v) => ({ value: v.tag_value, resources: v.resources, cost: v.cost })),
  );

  const specificity = classifySpecificity(distinctValues);

  const sprawl = checkSprawl({
    tagKey,
    values: distinctValues.map((v) => ({ tag_value: v.tag_value, cost: v.cost })),
    threshold: 50,
  });

  const naming = findNamingViolations({
    tagKey,
    regex: '^[A-Za-z][A-Za-z0-9-]*$',
    values: distinctValues.map((v) => ({ tag_value: v.tag_value, cost: v.cost })),
  });

  const score = computeScore({
    coveragePct: coverage.byCost,
    consistencyVariations: preClusters.length,
    specificityIssues: specificity.length,
    completenessRate: 100,
    sprawlAlerts: sprawl ? 1 : 0,
    namingViolations: naming.length,
    driftEvents: 0,
  });

  return {
    score,
    coverage,
    preClusters,
    specificity,
    sprawl,
    naming,
    totalUntaggedCost: untagged,
    uniqueTagValues: distinctValues.length,
  };
}

export async function getDistinctValuesForTag(
  tagKey: string,
): Promise<Array<{ tag_value: string; resources: number; cost: number }>> {
  if (isFakeMode()) {
    return fakeTagSpend(tagKey)
      .filter((r) => r.tag_value !== '_untagged_')
      .map((r) => ({
        tag_value: r.tag_value,
        resources: r.resource_count,
        cost: r.total_cost,
      }));
  }
  const period = firstOfMonth();
  const rows = await getDistinctTagValues(tagKey, period);
  return rows.map((r) => ({
    tag_value: r.tag_value,
    resources: Number(r.resources),
    cost: Number(r.cost),
  }));
}
