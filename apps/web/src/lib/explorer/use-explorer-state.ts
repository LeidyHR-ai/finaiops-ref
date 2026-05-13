'use client';

import { useQueryStates, parseAsString } from 'nuqs';
import type { Granularity, Metric, ExplorerFilter } from './types';

const parsers = {
  from: parseAsString.withDefault(''),
  to: parseAsString.withDefault(''),
  gran: parseAsString.withDefault('day'),
  metric: parseAsString.withDefault('EffectiveCost'),
  gb: parseAsString.withDefault(''),
  filters: parseAsString.withDefault('[]'),
};

export interface ExplorerState {
  from: string;
  to: string;
  gran: Granularity;
  metric: Metric;
  gb: string;
  filters: ExplorerFilter[];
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
      : 'day',
    metric: raw.metric === 'BilledCost' ? 'BilledCost' : 'EffectiveCost',
    gb: raw.gb,
    filters,
  };
  function setState(patch: Partial<ExplorerState>) {
    const next: Record<string, string> = {};
    if (patch.from !== undefined) next.from = patch.from;
    if (patch.to !== undefined) next.to = patch.to;
    if (patch.gran !== undefined) next.gran = patch.gran;
    if (patch.metric !== undefined) next.metric = patch.metric;
    if (patch.gb !== undefined) next.gb = patch.gb;
    if (patch.filters !== undefined) next.filters = JSON.stringify(patch.filters);
    void setRaw(next);
  }
  return [state, setState] as const;
}
