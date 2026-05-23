import { isFakeMode } from '@/lib/data/source';
import { fakeTagSpend } from '@/lib/data/fake-data';
import { getMonthlySpendByTag } from '@/lib/fabric/queries/tags';
import type { GlobalFilters } from '@/lib/filters/global';
import {
  addMonths,
  endOfYesterdayInTenantTz,
  firstOfMonth,
  firstOfMonthInTenantTz,
} from '@/lib/util/sql-dates';

export interface SpendingByTagRow {
  tag_value: string;
  cost: number;
  prev_cost: number;
  delta_pct: number | null;
  resources: number;
}

function aggregateByTag(
  rows: Array<{ tag_key: string; tag_value: string; total_cost: number; resource_count: number }>,
): Array<{ tag_key: string; tag_value: string; total_cost: number; resource_count: number }> {
  const totals = new Map<
    string,
    { tag_key: string; tag_value: string; total_cost: number; resource_count: number }
  >();
  for (const row of rows) {
    // Composite key con NUL separator (no aparece en tags) para distinguir
    // sentinel `_untagged_` de tag_values legítimos vacíos.
    const mapKey = `${row.tag_key} ${row.tag_value}`;
    const current = totals.get(mapKey) ?? {
      tag_key: row.tag_key,
      tag_value: row.tag_value,
      total_cost: 0,
      resource_count: 0,
    };
    current.total_cost += Number(row.total_cost);
    current.resource_count += Number(row.resource_count);
    totals.set(mapKey, current);
  }
  return Array.from(totals.values());
}

// Primer día del mes anterior. Sin argumento usa el mes anterior en tenant tz
// (no UTC) para que coincida con "Mes anterior" del PageControlBar.
function firstOfPrevMonth(d?: Date): Date {
  if (d === undefined) {
    const firstOfThis = firstOfMonthInTenantTz();
    const lastOfPrev = new Date(firstOfThis.getTime() - 86_400_000);
    return new Date(Date.UTC(lastOfPrev.getUTCFullYear(), lastOfPrev.getUTCMonth(), 1));
  }
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
}

export async function getSpendingByTag(
  f: GlobalFilters,
  tagKey: string,
): Promise<SpendingByTagRow[]> {
  if (isFakeMode()) {
    const cur = fakeTagSpend(tagKey);
    return cur
      .filter((r) => r.tag_key !== '_untagged_')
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

  const from = f.from ?? firstOfMonth();
  // Upper bound default = ayer en hora del tenant (D-1 local). Hoy local
  // aún se está ingiriendo en Azure CM → caída visual engañosa a cero.
  const to = f.to ?? endOfYesterdayInTenantTz();
  const prevFrom = f.from || f.to ? addMonths(from, -1) : firstOfPrevMonth();
  const prevTo = addMonths(to, -1);

  const [cur, prev] = await Promise.all([
    getMonthlySpendByTag({
      tagKey,
      from,
      to,
      subAccountIds: f.subs,
      currency: f.cur,
    }),
    getMonthlySpendByTag({
      tagKey,
      from: prevFrom,
      to: prevTo,
      subAccountIds: f.subs,
      currency: f.cur,
    }),
  ]);
  const currentRows = aggregateByTag(cur);
  const prevMap = new Map(aggregateByTag(prev).map((r) => [r.tag_value, Number(r.total_cost)]));
  return currentRows
    .filter((r) => r.tag_key !== '_untagged_')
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
