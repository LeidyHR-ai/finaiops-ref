import { isFakeMode } from '@/lib/data/source';
import {
  fakeMoMComparison,
  fakeTopServicesThisMonth,
  fakeAnomalies,
  fakeTagSpend,
} from '@/lib/data/fake-data';
import { getMonthlySpendByService, getMoMComparison } from '@/lib/fabric/queries/spend';
import { listAnomalyEvents } from '@/lib/fabric/queries/anomalies';
import { getMonthlySpendByTag } from '@/lib/fabric/queries/tags';
import { DEFAULT_TAG_KEY_CANONICAL } from '@/lib/config/tags';
import type { GlobalFilters } from '@/lib/filters/global';
import { daysAgoInTenantTz } from '@/lib/util/sql-dates';
import { getTrendSeries, type StackBy } from './trends';

export interface OverviewData {
  mom: { current: number; previous: number; deltaPct: number };
  topServices: Array<{ service_name: string; total: number }>;
  dailySeries: Array<Record<string, unknown>>;
  dailyCategories: string[];
  anomaliesCount: number;
  coveragePct: number;
}

// Wrapper sobre daysAgoInTenantTz para preservar la signature original
// `lastNDays(n)`. Hoy resuelve en hora del tenant (America/Bogota) en lugar
// de UTC — evita el desfase de día calendario cuando el usuario abre tarde
// en la noche local.
function lastNDays(n: number): Date {
  return daysAgoInTenantTz(n);
}

export async function getOverviewData(
  filters: GlobalFilters,
  stackBy: StackBy = 'service_category',
): Promise<OverviewData> {
  // Daily series viene de getTrendSeries (mismo SQL battle-tested que /trends
  // usa para sus 5 dimensiones). Si filters.from es null, default a 90 días.
  const dailyFilters: GlobalFilters = {
    ...filters,
    from: filters.from ?? lastNDays(90),
  };

  if (isFakeMode()) {
    const trend = await getTrendSeries(dailyFilters, 'day', stackBy);
    const tagSpend = fakeTagSpend(DEFAULT_TAG_KEY_CANONICAL);
    const tagged = tagSpend
      .filter((r) => r.tag_key !== '_untagged_')
      .reduce((a, b) => a + b.total_cost, 0);
    const total = tagSpend.reduce((a, b) => a + b.total_cost, 0);
    return {
      mom: fakeMoMComparison(),
      topServices: fakeTopServicesThisMonth(),
      dailySeries: trend.rows,
      dailyCategories: trend.categories,
      anomaliesCount: fakeAnomalies().length,
      coveragePct: total === 0 ? 0 : (tagged / total) * 100,
    };
  }

  const baseFilters = {
    subAccountIds: filters.subs,
    from: filters.from ?? undefined,
    to: filters.to ?? undefined,
    currency: filters.cur,
  };
  const [mom, top, trend, anomalies, tagSpend] = await Promise.all([
    getMoMComparison(baseFilters),
    getMonthlySpendByService({ ...baseFilters, topN: 10 }),
    getTrendSeries(dailyFilters, 'day', stackBy),
    listAnomalyEvents({
      from: filters.from ?? lastNDays(7),
      to: filters.to ?? undefined,
      subAccountIds: filters.subs,
      currency: filters.cur,
      minZScore: 2,
      topN: 50,
    }),
    getMonthlySpendByTag({
      tagKey: DEFAULT_TAG_KEY_CANONICAL,
      from: filters.from ?? undefined,
      to: filters.to ?? undefined,
      subAccountIds: filters.subs,
      currency: filters.cur,
    }),
  ]);

  const tagged = tagSpend
    .filter((r) => r.tag_key !== '_untagged_')
    .reduce((a, b) => a + Number(b.total_cost), 0);
  const total = tagSpend.reduce((a, b) => a + Number(b.total_cost), 0);

  return {
    mom: {
      current: mom.current,
      previous: mom.previous,
      deltaPct: mom.deltaPct,
    },
    topServices: top.map((s) => ({ service_name: s.service_name, total: Number(s.total) })),
    dailySeries: trend.rows,
    dailyCategories: trend.categories,
    anomaliesCount: anomalies.length,
    coveragePct: total === 0 ? 0 : (tagged / total) * 100,
  };
}
