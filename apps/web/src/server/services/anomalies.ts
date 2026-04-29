import { isFakeMode } from '@/lib/data/source';
import { fakeAnomalies } from '@/lib/data/fake-data';
import {
  listAnomalies,
  severityFromZ,
  type AnomalyRow,
  type Severity,
} from '@/lib/fabric/queries/anomalies';
import type { GlobalFilters } from '@/lib/filters/global';

export interface AnomalyDisplay extends AnomalyRow {
  severity: Severity;
}

export async function getAnomaliesData(
  f: GlobalFilters,
  opts: { severities?: Severity[]; minZ?: number } = {},
): Promise<AnomalyDisplay[]> {
  let rows: AnomalyRow[];
  if (isFakeMode()) {
    rows = fakeAnomalies();
  } else {
    rows = await listAnomalies({
      from: f.from ?? undefined,
      to: f.to ?? undefined,
      subAccountIds: f.subs,
      currency: f.cur,
      minZScore: opts.minZ ?? 2,
      topN: 200,
    });
  }
  const decorated: AnomalyDisplay[] = rows.map((r) => ({
    ...r,
    severity: severityFromZ(Number(r.z_score)),
    billed_cost: Number(r.billed_cost),
    baseline_30d: Number(r.baseline_30d),
    z_score: Number(r.z_score),
  }));
  if (opts.severities && opts.severities.length > 0) {
    return decorated.filter((d) => opts.severities!.includes(d.severity));
  }
  return decorated;
}
