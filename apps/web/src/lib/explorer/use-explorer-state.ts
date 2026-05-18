'use client';

import { useQueryStates, parseAsString, parseAsIsoDate } from 'nuqs';
import type { Granularity, Metric, ExplorerFilter } from './types';

// from/to MUST use parseAsIsoDate (same parser as useGlobalFilters consumed
// by DateRangeInline + SubAccountFilter). If dos hooks watchean la misma URL
// key con parsers distintos, el cache interno de nuqs devuelve el tipo
// equivocado a uno de los dos → `.toISOString is not a function` crash.
// Defaults coordinados con parseExplorerQuery (server-side). Si cambian
// acá, también allá.
const parsers = {
  from: parseAsIsoDate,
  to: parseAsIsoDate,
  gran: parseAsString.withDefault('month'),
  metric: parseAsString.withDefault('EffectiveCost'),
  gb: parseAsString.withDefault('SubAccountName'),
  filters: parseAsString.withDefault('[]'),
};

export interface ExplorerState {
  from: Date | null;
  to: Date | null;
  gran: Granularity;
  metric: Metric;
  gb: string;
  filters: ExplorerFilter[];
}

export interface ExplorerStatePatch {
  from?: Date | null;
  to?: Date | null;
  gran?: Granularity;
  metric?: Metric;
  gb?: string;
  filters?: ExplorerFilter[];
}

export function useExplorerState() {
  const [raw, setRaw] = useQueryStates(parsers, { shallow: false });
  // shallow:false REQUIRED — server re-render must trigger on URL change.
  let filters: ExplorerFilter[] = [];
  try {
    filters = JSON.parse(raw.filters || '[]');
  } catch {
    filters = [];
  }
  const state: ExplorerState = {
    from: raw.from,
    to: raw.to,
    gran: (['day', 'week', 'month'] as const).includes(raw.gran as Granularity)
      ? (raw.gran as Granularity)
      : 'month',
    metric: raw.metric === 'BilledCost' ? 'BilledCost' : 'EffectiveCost',
    gb: raw.gb,
    filters,
  };
  function setState(patch: ExplorerStatePatch) {
    const next: Record<string, string | Date | null> = {};
    if (patch.from !== undefined) next.from = patch.from;
    if (patch.to !== undefined) next.to = patch.to;
    if (patch.gran !== undefined) next.gran = patch.gran;
    if (patch.metric !== undefined) next.metric = patch.metric;
    if (patch.gb !== undefined) next.gb = patch.gb;
    if (patch.filters !== undefined) next.filters = JSON.stringify(patch.filters);
    void setRaw(next as Parameters<typeof setRaw>[0]);
  }
  return [state, setState] as const;
}
