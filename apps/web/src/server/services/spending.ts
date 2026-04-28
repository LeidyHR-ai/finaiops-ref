import { isFakeMode } from '@/lib/data/source';
import { fakeTagSpend } from '@/lib/data/fake-data';
import { getMonthlySpendByTag } from '@/lib/fabric/queries/tags';
import type { GlobalFilters } from '@/lib/filters/global';

export interface SpendingByTagRow {
  tag_value: string;
  cost: number;
  prev_cost: number;
  delta_pct: number | null;
  resources: number;
}

function firstOfMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function firstOfPrevMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
}

function lastOfPrevMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0));
}

export async function getSpendingByTag(
  f: GlobalFilters,
  tagKey: string,
): Promise<SpendingByTagRow[]> {
  if (isFakeMode()) {
    const cur = fakeTagSpend(tagKey);
    return cur
      .filter((r) => r.tag_value !== '_untagged_')
      .map((r) => {
        const prev = r.total_cost * (0.85 + Math.random() * 0.3);
        return {
          tag_value: r.tag_value,
          cost: r.total_cost,
          prev_cost: prev,
          delta_pct: ((r.total_cost - prev) / prev) * 100,
          resources: r.resource_count,
        };
      })
      .sort((a, b) => b.cost - a.cost);
  }

  const [cur, prev] = await Promise.all([
    getMonthlySpendByTag({
      tagKey,
      from: firstOfMonth(),
      to: new Date(),
      subAccountIds: f.subs,
    }),
    getMonthlySpendByTag({
      tagKey,
      from: firstOfPrevMonth(),
      to: lastOfPrevMonth(),
      subAccountIds: f.subs,
    }),
  ]);
  const prevMap = new Map(prev.map((r) => [r.tag_value, Number(r.total_cost)]));
  return cur
    .filter((r) => r.tag_value !== '_untagged_')
    .map((r) => {
      const cost = Number(r.total_cost);
      const prevCost = prevMap.get(r.tag_value) ?? 0;
      return {
        tag_value: r.tag_value,
        cost,
        prev_cost: prevCost,
        delta_pct: prevCost === 0 ? null : ((cost - prevCost) / prevCost) * 100,
        resources: Number(r.resource_count),
      };
    })
    .sort((a, b) => b.cost - a.cost);
}
