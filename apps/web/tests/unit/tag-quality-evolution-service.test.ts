// apps/web/tests/unit/tag-quality-evolution-service.test.ts
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { TagSpendRow } from '@/lib/fabric/queries/tag-coverage-evolution';

vi.mock('@/lib/fabric/queries/tag-coverage-evolution', () => ({
  getMonthlyTagSpend: vi.fn(),
  getDailyTagSpend: vi.fn(),
}));

vi.mock('@/lib/fabric/queries/dimensions', () => ({
  listSubAccounts: vi.fn().mockResolvedValue([
    { sub_account_id: 'subA', sub_account_name: 'TI724-PRODUCCION' },
    { sub_account_id: 'subB', sub_account_name: 'FinOps' },
  ]),
}));

import { getMonthlyTagSpend } from '@/lib/fabric/queries/tag-coverage-evolution';
import { getCoverageEvolution } from '@/server/services/tag-quality-evolution';

const TODAY = new Date('2026-06-02T12:00:00Z');

const rowsMonthlyOwner = (): TagSpendRow[] => [
  { periodStart: '2026-02-01', subId: 'subA', tagKey: 'Owner', costWithValue: 60, costTotal: 100 },
  {
    periodStart: '2026-02-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
  { periodStart: '2026-03-01', subId: 'subA', tagKey: 'Owner', costWithValue: 70, costTotal: 100 },
  {
    periodStart: '2026-03-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
  { periodStart: '2026-04-01', subId: 'subA', tagKey: 'Owner', costWithValue: 80, costTotal: 100 },
  {
    periodStart: '2026-04-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
  { periodStart: '2026-05-01', subId: 'subA', tagKey: 'Owner', costWithValue: 85, costTotal: 100 },
  {
    periodStart: '2026-05-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
  { periodStart: '2026-06-01', subId: 'subA', tagKey: 'Owner', costWithValue: 90, costTotal: 100 },
  {
    periodStart: '2026-06-01',
    subId: 'subA',
    tagKey: '_untagged_',
    costWithValue: 0,
    costTotal: 0,
  },
];

beforeEach(() => {
  vi.mocked(getMonthlyTagSpend).mockReset();
});

describe('getCoverageEvolution — agg mode', () => {
  it('una sola serie con cobertura por mes', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue(rowsMonthlyOwner());

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '6m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(result.series).toHaveLength(1);
    const pts = result.series[0]!.points.filter((p) => p.cobertura !== null);
    expect(pts.length).toBe(5);
    expect(pts[0]!.cobertura).toBeCloseTo(0.6, 2);
    expect(pts[4]!.cobertura).toBeCloseTo(0.9, 2);
  });

  it('KPIs agg: current, vs previous, vs range start', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue(rowsMonthlyOwner());

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '6m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(result.kpisAgg?.current).toBeCloseTo(0.9, 2);
    expect(result.kpisAgg?.vsPrevious).toBeCloseTo(0.05, 2);
    expect(result.kpisAgg?.vsRangeStart).toBeCloseTo(0.3, 2);
  });

  it('período con denominador 0 → cobertura null (gap)', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      { periodStart: '2026-04-01', subId: 'subA', tagKey: 'Owner', costWithValue: 0, costTotal: 0 },
      {
        periodStart: '2026-04-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 50,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    const aprPt = result.series[0]!.points.find((p) => p.periodStart === '2026-04-01');
    expect(aprPt?.cobertura).toBeNull();
  });

  it('mode agg + subAccountIds → pasa subAccountIds al query', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([]);

    await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'agg',
      subAccountIds: ['subA'],
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(getMonthlyTagSpend).toHaveBeenCalledWith(
      expect.objectContaining({ subAccountIds: ['subA'] }),
    );
  });

  it('contractRequiredKeys vacío + hasContract → series con gaps todo el rango', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: [],
      hasContract: true,
      today: TODAY,
    });

    expect(result.series).toHaveLength(1);
    expect(result.series[0]!.points.every((p) => p.cobertura === null)).toBe(true);
    expect(result.kpisAgg?.current).toBeNull();
  });
});

describe('getCoverageEvolution — per-sub mode', () => {
  it('una serie por sub presente en los datos', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 80,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subB',
        tagKey: 'Owner',
        costWithValue: 50,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subB',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 90,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subB',
        tagKey: 'Owner',
        costWithValue: 55,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subB',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'per-sub',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(result.series.length).toBe(2);
    expect(result.kpisPerSub).toHaveLength(2);
    const subA = result.kpisPerSub?.find((k) => k.subId === 'subA');
    expect(subA?.current).toBeCloseTo(0.9, 2);
    // Sub name resuelto desde dim_sub_account (mock).
    expect(subA?.subName).toBe('TI724-PRODUCCION');
    const subB = result.kpisPerSub?.find((k) => k.subId === 'subB');
    expect(subB?.subName).toBe('FinOps');
    // series también lleva el subName resuelto.
    const seriesA = result.series.find((s) => s.subId === 'subA');
    expect(seriesA?.subName).toBe('TI724-PRODUCCION');
  });

  it('fallback al subId cuando la sub no existe en dim_sub_account', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      {
        periodStart: '2026-06-01',
        subId: 'subUnknown',
        tagKey: 'Owner',
        costWithValue: 90,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subUnknown',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'per-sub',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    const sub = result.kpisPerSub?.find((k) => k.subId === 'subUnknown');
    // Sin match en dim_sub_account → subName usa el subId como fallback.
    expect(sub?.subName).toBe('subUnknown');
  });

  it('ignora subAccountId en mode per-sub', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      {
        periodStart: '2026-06-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 90,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subB',
        tagKey: 'Owner',
        costWithValue: 50,
        costTotal: 100,
      },
      {
        periodStart: '2026-06-01',
        subId: 'subB',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'per-sub',
      subAccountIds: ['subA'],
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(getMonthlyTagSpend).toHaveBeenCalledWith(
      expect.not.objectContaining({ subAccountIds: expect.any(Array) }),
    );
  });
});

describe('getCoverageEvolution — year granularity', () => {
  it('year agg incluye mes corriente del año actual (no se corta en enero)', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      {
        periodStart: '2026-01-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 10,
        costTotal: 100,
      },
      {
        periodStart: '2026-01-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: 'Owner',
        costWithValue: 90,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'year',
      range: 'all',
      selectedKey: 'Owner',
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    // Verifica que endISO permite leer hasta fin de mes corriente, no inicio de año.
    expect(getMonthlyTagSpend).toHaveBeenCalledWith(
      expect.objectContaining({ endISO: '2026-07-01' }),
    );
  });
});

describe('getCoverageEvolution — C7 per-key denominator (adversarial 2026-06-05)', () => {
  it('worked example master report: 2 keys + untagged 100/80/20 → 81.7%, no 45%', async () => {
    // Mismo escenario que docs/audits/2026-06-05-adversarial-master.md:
    //   Environment           costTotal 100, costWithValue 100
    //   Application_Service   costTotal  80, costWithValue  80
    //   _untagged_            costTotal  20
    //
    // Esperado per-key (spec):
    //   cov(Environment) = 100 / (100 + 20) = 0.833
    //   cov(App_Service) =  80 / ( 80 + 20) = 0.800
    //   avg = 0.8167 ≈ 81.7%
    //
    // Bug previo (bucket-wide denom 200):
    //   cov(Environment) = 100/200 = 0.500
    //   cov(App_Service) =  80/200 = 0.400
    //   avg = 0.450 = 45%
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: 'Environment',
        costWithValue: 100,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: 'Application_Service',
        costWithValue: 80,
        costTotal: 80,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 20,
      },
    ]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: ['Environment', 'Application_Service'],
      hasContract: true,
      today: TODAY,
    });

    const may = result.series[0]!.points.find((p) => p.periodStart === '2026-05-01');
    expect(may?.cobertura).toBeCloseTo(0.8167, 3);
    expect(may?.cobertura).not.toBeCloseTo(0.45, 2);
  });

  it('una key sin denom queda excluida del promedio (no arrastra 0)', async () => {
    // Application_Service no aparece en datos y _untagged_ es 0 → denom 0 →
    // se DROPEA (antes del fix, M8 también: push(0) bajaba el promedio).
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: 'Environment',
        costWithValue: 80,
        costTotal: 100,
      },
      {
        periodStart: '2026-05-01',
        subId: 'subA',
        tagKey: '_untagged_',
        costWithValue: 0,
        costTotal: 0,
      },
    ]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'month',
      range: '3m',
      selectedKey: null,
      mode: 'agg',
      contractRequiredKeys: ['Environment', 'Application_Service'],
      hasContract: true,
      today: TODAY,
    });

    const may = result.series[0]!.points.find((p) => p.periodStart === '2026-05-01');
    expect(may?.cobertura).toBeCloseTo(0.8, 2);
  });
});

describe('getCoverageEvolution — clamp warning', () => {
  it('day + 12m → warning de auto-clamp', async () => {
    vi.mocked(getMonthlyTagSpend).mockResolvedValue([]);
    const { getDailyTagSpend } = await import('@/lib/fabric/queries/tag-coverage-evolution');
    vi.mocked(getDailyTagSpend).mockResolvedValue([]);

    const result = await getCoverageEvolution({
      tenantId: 'TI724',
      granularity: 'day',
      range: '12m',
      selectedKey: 'Owner',
      mode: 'agg',
      contractRequiredKeys: ['Owner'],
      hasContract: true,
      today: TODAY,
    });

    expect(result.clampedRange).toEqual({ requested: '12m', effective: '1m' });
    expect(result.warnings).toContain('Granularidad daily limitada a 35 días');
  });
});
