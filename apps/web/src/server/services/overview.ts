import { isFakeMode } from '@/lib/data/source';
import {
  fakeDailySpend,
  fakeMoMComparison,
  fakeTopServicesThisMonth,
  fakeAnomalies,
  fakeTagSpend,
} from '@/lib/data/fake-data';
import {
  getDailySpend,
  getMonthlySpendByService,
  getMoMComparison,
} from '@/lib/fabric/queries/spend';
import { listAnomalies } from '@/lib/fabric/queries/anomalies';
import { getMonthlySpendByTag } from '@/lib/fabric/queries/tags';
import { DEFAULT_TAG_KEY_CANONICAL } from '@/lib/config/tags';
import type { GlobalFilters } from '@/lib/filters/global';
import { daysAgoInTenantTz } from '@/lib/util/sql-dates';

export interface OverviewData {
  mom: { current: number; previous: number; deltaPct: number };
  topServices: Array<{ service_name: string; total: number }>;
  dailySeries: Array<Record<string, unknown>>;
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

function buildDailySeries(
  rows: Array<{
    charge_period_start: Date;
    service_category?: string | null;
    service_name?: string;
    total_billed: number;
  }>,
): Array<Record<string, unknown>> {
  const byDay = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const day = new Date(r.charge_period_start).toISOString().slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, { day });
    const entry = byDay.get(day)!;
    const k = r.service_category ?? r.service_name ?? 'Other';
    entry[k] = (Number(entry[k] ?? 0) + Number(r.total_billed)) as number;
  }
  return Array.from(byDay.values()).sort((a, b) => String(a.day).localeCompare(String(b.day)));
}

export async function getOverviewData(filters: GlobalFilters): Promise<OverviewData> {
  if (isFakeMode()) {
    const daily = fakeDailySpend(90);
    const tagSpend = fakeTagSpend(DEFAULT_TAG_KEY_CANONICAL);
    const tagged = tagSpend
      .filter((r) => r.tag_key !== '_untagged_')
      .reduce((a, b) => a + b.total_cost, 0);
    const total = tagSpend.reduce((a, b) => a + b.total_cost, 0);
    return {
      mom: fakeMoMComparison(),
      topServices: fakeTopServicesThisMonth(),
      dailySeries: buildDailySeries(daily),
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
  const [mom, top, daily, anomalies, tagSpend] = await Promise.all([
    getMoMComparison(baseFilters),
    getMonthlySpendByService({ ...baseFilters, topN: 10 }),
    getDailySpend({ ...baseFilters, from: filters.from ?? lastNDays(90) }),
    listAnomalies({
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
    dailySeries: buildDailySeries(
      daily.map((r) => ({
        charge_period_start: r.charge_period_start,
        service_category: r.service_category,
        service_name: r.service_name,
        total_billed: Number(r.total_billed),
      })),
    ),
    anomaliesCount: anomalies.length,
    coveragePct: total === 0 ? 0 : (tagged / total) * 100,
  };
}
