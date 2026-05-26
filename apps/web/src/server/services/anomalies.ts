import { isFakeMode } from '@/lib/data/source';
import { fakeAnomalies } from '@/lib/data/fake-data';
import {
  listAnomalies,
  listAnomalyEvents,
  severityFromZ,
  type AnomalyEvent,
  type AnomalyRow,
  type Severity,
} from '@/lib/fabric/queries/anomalies';
import type { GlobalFilters } from '@/lib/filters/global';

export interface AnomalyDisplay extends AnomalyRow {
  severity: Severity;
}

export interface AnomalyEventDisplay extends AnomalyEvent {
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

// Versión por evento: días consecutivos del mismo (sub × service × region)
// llegan agrupados desde el query, ya ordenados por $impact descendente.
// Severity se calcula sobre max_abs_z del evento.
export async function getAnomalyEventsData(
  f: GlobalFilters,
  opts: { severities?: Severity[]; minZ?: number } = {},
): Promise<AnomalyEventDisplay[]> {
  let events: AnomalyEvent[];
  if (isFakeMode()) {
    // En fake mode no hay continuidad temporal real entre filas — cada anomalía
    // sintética se trata como evento de 1 día.
    const rows = fakeAnomalies();
    events = rows.map((r) => ({
      event_start: r.charge_period_start,
      event_end: r.charge_period_start,
      event_days: 1,
      sub_account_id: r.sub_account_id,
      sub_account_name: r.sub_account_name,
      service_name: r.service_name,
      region_id: '',
      total_cost: Number(r.billed_cost),
      avg_baseline: Number(r.baseline_30d),
      total_impact: Math.abs(Number(r.billed_cost) - Number(r.baseline_30d)),
      max_abs_z: Math.abs(Number(r.z_score)),
    }));
    events.sort((a, b) => b.total_impact - a.total_impact);
  } else {
    events = await listAnomalyEvents({
      from: f.from ?? undefined,
      to: f.to ?? undefined,
      subAccountIds: f.subs,
      currency: f.cur,
      minZScore: opts.minZ ?? 2,
      topN: 200,
    });
  }
  const decorated: AnomalyEventDisplay[] = events.map((e) => ({
    ...e,
    severity: severityFromZ(e.max_abs_z),
  }));
  if (opts.severities && opts.severities.length > 0) {
    return decorated.filter((d) => opts.severities!.includes(d.severity));
  }
  return decorated;
}
