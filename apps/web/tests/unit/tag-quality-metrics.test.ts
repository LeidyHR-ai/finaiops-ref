import { describe, it, expect, vi } from 'vitest';
import { aggregateMetrics } from '../../src/server/services/tag-quality-metrics';
import type { Contract } from '@/lib/tag-quality/contract-types';

// Wave 2: getTagQualityMetrics ahora invoca getGovernanceTotals + getKeyPresenceAmount
// que tocan el Fabric pool (KV-dependent). Mock module-level (vi.mock se hoistea)
// para que los tests de getTagQualityMetrics no necesiten KV_FINAIOPS_URI.
vi.mock('../../src/lib/fabric/queries/tag-governance', () => ({
  getGovernanceTotals: vi.fn().mockResolvedValue({ total: 0, governed: 0 }),
  getKeyPresenceAmount: vi.fn().mockResolvedValue(0),
}));

const baseContract: Contract = {
  id: 'c1',
  tenantId: 'ti724',
  version: 1,
  signedAt: new Date('2026-05-01'),
  signedBy: 'juan',
  status: 'active',
  keys: [
    {
      name: 'Application_Service',
      isRequired: true,
      values: [{ name: 'FinAiOps', isOpenSet: false }],
    },
    {
      name: 'Environment',
      isRequired: true,
      values: [{ name: 'prod', isOpenSet: false }],
    },
  ],
  subOverrides: [],
};

const subs = [
  { subAccountId: 'sub-a', subAccountName: 'Cloud' },
  { subAccountId: 'sub-b', subAccountName: 'Dev' },
];

describe('aggregateMetrics', () => {
  it('null Calidad when denominator is 0 (no costs with required keys)', () => {
    const m = aggregateMetrics({
      contract: baseContract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Application_Service: 0,
          cost_canonical_Application_Service: 0,
          cost_present_Environment: 0,
          cost_canonical_Environment: 0,
          cost_covered: 0,
          cost_total: 100,
        },
      ],
    });
    expect(m.calidad).toBeNull();
    expect(m.cobertura).toBe(0);
  });

  it('computes weighted tenant average from subs', () => {
    const m = aggregateMetrics({
      contract: baseContract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Application_Service: 80,
          cost_canonical_Application_Service: 72,
          cost_present_Environment: 80,
          cost_canonical_Environment: 80,
          cost_covered: 80,
          cost_total: 80,
        },
        {
          SubAccountId: 'sub-b',
          cost_present_Application_Service: 10,
          cost_canonical_Application_Service: 5,
          cost_present_Environment: 10,
          cost_canonical_Environment: 10,
          cost_covered: 10,
          cost_total: 20,
        },
      ],
    });
    expect(m.cobertura).toBeCloseTo(0.9, 4);
    expect(m.calidad).toBeGreaterThan(0.8);
    expect(m.calidad).toBeLessThan(0.95);
  });

  it('returns null calidad when all required keys lack usable values', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [
        {
          name: 'Owner',
          isRequired: true,
          values: [{ name: '', isOpenSet: false }],
        },
      ],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Owner: 50,
          cost_canonical_Owner: 50,
          cost_covered: 50,
          cost_total: 100,
        },
      ],
    });
    expect(m.warnings).toEqual([{ key: 'Owner', reason: 'no-values' }]);
    expect(m.calidad).toBeNull();
    expect(m.byKey.find((k) => k.key === 'Owner')?.calidad).toBeNull();
  });

  it('skips required-no-values keys from per-sub calidad ratios', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [
        // Owner: required, NO values usables (igual al caso real del cliente)
        { name: 'Owner', isRequired: true, values: [{ name: '', isOpenSet: false }] },
        // Environment: required, CON values usables
        { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
      ],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          // Owner present con value vacío → SQL fallback canonical=present
          cost_present_Owner: 100,
          cost_canonical_Owner: 100,
          // Environment present, 80% canonical
          cost_present_Environment: 100,
          cost_canonical_Environment: 80,
          cost_covered: 100,
          cost_total: 100,
        },
      ],
    });
    // Calidad del sub debe ser SOLO el ratio de Environment (0.8), NO promedio con Owner (1.0).
    expect(m.bySub[0]!.calidad).toBeCloseTo(0.8, 4);
    expect(m.calidad).toBeCloseTo(0.8, 4);
  });

  it('byKey[k].calidad is null for required-no-values key', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [
        { name: 'Owner', isRequired: true, values: [{ name: '', isOpenSet: false }] },
        { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
      ],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Owner: 100,
          cost_canonical_Owner: 100,
          cost_present_Environment: 100,
          cost_canonical_Environment: 80,
          cost_covered: 100,
          cost_total: 100,
        },
      ],
    });
    expect(m.byKey.find((k) => k.key === 'Owner')?.calidad).toBeNull();
    expect(m.byKey.find((k) => k.key === 'Environment')?.calidad).toBeCloseTo(0.8, 4);
  });

  it('returns empty metrics with null calidad for null contract', () => {
    const m = aggregateMetrics({ contract: null, subs, rows: [] });
    expect(m.calidad).toBeNull();
    expect(m.cobertura).toBeNull();
    expect(m.bySub).toEqual([]);
    expect(m.byKey).toEqual([]);
    expect(m.warnings).toEqual([]);
  });

  it('cobertura del tenant = promedio simple de byKey[k].cobertura para required keys con values usables', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [
        { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
        { name: 'CostCenter', isRequired: true, values: [{ name: 'CC1', isOpenSet: false }] },
        { name: 'Owner', isRequired: false, values: [{ name: 'x', isOpenSet: false }] },
      ],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Environment: 900,
          cost_canonical_Environment: 900,
          cost_present_CostCenter: 500,
          cost_canonical_CostCenter: 500,
          cost_present_Owner: 200,
          cost_canonical_Owner: 200,
          cost_covered: 0,
          cost_total: 1000,
        },
      ],
    });
    expect(m.cobertura).toBeCloseTo(0.7, 4);
  });

  it('cobertura por sub = promedio simple (mismo cálculo, distinto scope)', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [
        { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
        { name: 'CostCenter', isRequired: true, values: [{ name: 'CC1', isOpenSet: false }] },
      ],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Environment: 800,
          cost_canonical_Environment: 800,
          cost_present_CostCenter: 200,
          cost_canonical_CostCenter: 200,
          cost_covered: 0,
          cost_total: 1000,
        },
        {
          SubAccountId: 'sub-b',
          cost_present_Environment: 400,
          cost_canonical_Environment: 400,
          cost_present_CostCenter: 600,
          cost_canonical_CostCenter: 600,
          cost_covered: 0,
          cost_total: 1000,
        },
      ],
    });
    expect(m.bySub.find((s) => s.subId === 'sub-a')?.cobertura).toBeCloseTo(0.5, 4);
    expect(m.bySub.find((s) => s.subId === 'sub-b')?.cobertura).toBeCloseTo(0.5, 4);
    expect(m.cobertura).toBeCloseTo(0.5, 4);
  });

  it('cobertura = null cuando 0 keys requeridas con values usables', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [{ name: 'Owner', isRequired: false, values: [{ name: 'x', isOpenSet: false }] }],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Owner: 500,
          cost_canonical_Owner: 500,
          cost_covered: 0,
          cost_total: 1000,
        },
      ],
    });
    expect(m.cobertura).toBeNull();
    expect(m.bySub[0]!.cobertura).toBeNull();
  });

  it('cobertura excluye required keys sin values usables del promedio', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [
        { name: 'Owner', isRequired: true, values: [{ name: '', isOpenSet: false }] },
        { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
      ],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Owner: 100,
          cost_canonical_Owner: 100,
          cost_present_Environment: 800,
          cost_canonical_Environment: 800,
          cost_covered: 0,
          cost_total: 1000,
        },
      ],
    });
    expect(m.cobertura).toBeCloseTo(0.8, 4);
  });
});

describe('aggregateMetrics — costNoPresent', () => {
  it('computes costNoPresent excluding aflojada subs', () => {
    const contract: Contract = {
      ...baseContract,
      subOverrides: [{ subAccountId: 'sub-b', keyName: 'Environment', aflojaRequerida: true }],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Application_Service: 50,
          cost_canonical_Application_Service: 50,
          cost_present_Environment: 50,
          cost_canonical_Environment: 50,
          cost_covered: 50,
          cost_total: 100,
        },
        {
          SubAccountId: 'sub-b',
          cost_present_Application_Service: 20,
          cost_canonical_Application_Service: 20,
          cost_present_Environment: 0,
          cost_canonical_Environment: 0,
          cost_covered: 20,
          cost_total: 30,
        },
      ],
    });
    const envKey = m.byKey.find((k) => k.key === 'Environment')!;
    // sub-a: cost_no_present = 100-50 = 50 (not aflojada)
    // sub-b: cost_no_present = 0 (aflojada — excluded)
    expect(envKey.costNoPresent).toBe(50);

    const appKey = m.byKey.find((k) => k.key === 'Application_Service')!;
    // sub-a: 100-50 = 50; sub-b: 30-20 = 10; total = 60 (no aflojada for Application_Service)
    expect(appKey.costNoPresent).toBe(60);
  });

  it('costNoPresent is 0 for non-required keys', () => {
    const contract: Contract = {
      ...baseContract,
      keys: [...baseContract.keys, { name: 'CostCenter', isRequired: false, values: [] }],
    };
    const m = aggregateMetrics({
      contract,
      subs,
      rows: [
        {
          SubAccountId: 'sub-a',
          cost_present_Application_Service: 80,
          cost_canonical_Application_Service: 80,
          cost_present_Environment: 80,
          cost_canonical_Environment: 80,
          cost_present_CostCenter: 0,
          cost_canonical_CostCenter: 0,
          cost_covered: 80,
          cost_total: 100,
        },
      ],
    });
    const ccKey = m.byKey.find((k) => k.key === 'CostCenter')!;
    expect(ccKey.costNoPresent).toBe(0);
  });
});

describe('getTagQualityMetrics', () => {
  it('returns empty metrics when no active contract', async () => {
    vi.resetModules();
    vi.doMock('../../src/server/services/tag-contract', () => ({
      getActiveContract: vi.fn().mockResolvedValue(null),
    }));
    vi.doMock('../../src/lib/fabric/queries/tag-coverage', () => ({
      runTagCoverage: vi.fn(),
      sanitize: (n: string) => n.replace(/[^A-Za-z0-9_]/g, '_'),
    }));
    vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
      listSubAccounts: vi.fn().mockResolvedValue([]),
    }));
    vi.doMock('../../src/lib/fabric/queries/tags', () => ({
      getDetectedTagKeys: vi.fn().mockResolvedValue([]),
    }));
    try {
      const mod = await import('../../src/server/services/tag-quality-metrics');
      const m = await mod.getTagQualityMetrics('ti724');
      expect(m.calidad).toBeNull();
      expect(m.cobertura).toBeNull();
      expect(m.byKey).toEqual([]);
      expect(m.defaultExplorerKey).toBeNull();
    } finally {
      vi.doUnmock('../../src/server/services/tag-contract');
      vi.doUnmock('../../src/lib/fabric/queries/tag-coverage');
      vi.doUnmock('../../src/lib/fabric/queries/dimensions');
      vi.doUnmock('../../src/lib/fabric/queries/tags');
    }
  });

  it('returns defaultExplorerKey = key con más costo cuando no hay contrato', async () => {
    vi.resetModules();
    vi.doMock('../../src/server/services/tag-contract', () => ({
      getActiveContract: vi.fn().mockResolvedValue(null),
    }));
    vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
      listSubAccounts: vi.fn().mockResolvedValue([]),
    }));
    vi.doMock('../../src/lib/fabric/queries/tags', () => ({
      getDetectedTagKeys: vi.fn().mockResolvedValue([
        { tag_key: 'Application_Service', total_cost: 50000, values_count: 5 },
        { tag_key: 'Environment', total_cost: 30000, values_count: 3 },
      ]),
    }));
    try {
      const mod = await import('../../src/server/services/tag-quality-metrics');
      const m = await mod.getTagQualityMetrics('ti724');
      expect(m.defaultExplorerKey).toBe('Application_Service');
      expect(m.cobertura).toBeNull();
    } finally {
      vi.doUnmock('../../src/server/services/tag-contract');
      vi.doUnmock('../../src/lib/fabric/queries/dimensions');
      vi.doUnmock('../../src/lib/fabric/queries/tags');
    }
  });

  it('defaultExplorerKey = null cuando hay contrato firmado', async () => {
    vi.resetModules();
    vi.doMock('../../src/server/services/tag-contract', () => ({
      getActiveContract: vi.fn().mockResolvedValue({
        id: 'c1',
        tenantId: 'ti724',
        version: 1,
        signedAt: new Date(),
        signedBy: 'x',
        status: 'active',
        keys: [
          { name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] },
        ],
        subOverrides: [],
      }),
    }));
    vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
      listSubAccounts: vi.fn().mockResolvedValue([]),
    }));
    vi.doMock('../../src/lib/fabric/queries/tag-coverage', () => ({
      runTagCoverage: vi.fn().mockResolvedValue([]),
      sanitize: (n: string) => n.replace(/[^A-Za-z0-9_]/g, '_'),
    }));
    try {
      const mod = await import('../../src/server/services/tag-quality-metrics');
      const m = await mod.getTagQualityMetrics('ti724');
      expect(m.defaultExplorerKey).toBeNull();
    } finally {
      vi.doUnmock('../../src/server/services/tag-contract');
      vi.doUnmock('../../src/lib/fabric/queries/dimensions');
      vi.doUnmock('../../src/lib/fabric/queries/tag-coverage');
    }
  });
});

describe('getTagQualityMetrics — sub filter', () => {
  it('propagates subAccountId to runTagCoverage when provided', async () => {
    vi.resetModules();
    const runTagCoverageMock = vi.fn().mockResolvedValue([]);
    vi.doMock('../../src/server/services/tag-contract', () => ({
      getActiveContract: vi.fn().mockResolvedValue({
        id: 'c1',
        tenantId: 'ti724',
        version: 1,
        signedAt: new Date(),
        signedBy: 'x',
        status: 'active',
        keys: [{ name: 'Owner', isRequired: true, values: [{ name: 'x', isOpenSet: false }] }],
        subOverrides: [],
      }),
    }));
    vi.doMock('../../src/lib/fabric/queries/tag-coverage', () => ({
      runTagCoverage: runTagCoverageMock,
      sanitize: (n: string) => n.replace(/[^A-Za-z0-9_]/g, '_'),
    }));
    vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
      listSubAccounts: vi.fn().mockResolvedValue([]),
    }));
    try {
      const mod = await import('../../src/server/services/tag-quality-metrics');
      await mod.getTagQualityMetrics('ti724', { subAccountIds: ['sub-foo'] });
      expect(runTagCoverageMock).toHaveBeenCalledWith(
        expect.objectContaining({ subAccountIds: ['sub-foo'] }),
      );
    } finally {
      vi.doUnmock('../../src/server/services/tag-contract');
      vi.doUnmock('../../src/lib/fabric/queries/tag-coverage');
      vi.doUnmock('../../src/lib/fabric/queries/dimensions');
    }
  });

  it('normaliza array vacío de subAccountIds a undefined al pasar al query', async () => {
    vi.resetModules();
    const runTagCoverageMock = vi.fn().mockResolvedValue([]);
    vi.doMock('../../src/server/services/tag-contract', () => ({
      getActiveContract: vi.fn().mockResolvedValue({
        id: 'c1',
        tenantId: 'ti724',
        version: 1,
        signedAt: new Date(),
        signedBy: 'x',
        status: 'active',
        keys: [{ name: 'Owner', isRequired: true, values: [{ name: 'x', isOpenSet: false }] }],
        subOverrides: [],
      }),
    }));
    vi.doMock('../../src/lib/fabric/queries/tag-coverage', () => ({
      runTagCoverage: runTagCoverageMock,
      sanitize: (n: string) => n.replace(/[^A-Za-z0-9_]/g, '_'),
    }));
    vi.doMock('../../src/lib/fabric/queries/dimensions', () => ({
      listSubAccounts: vi.fn().mockResolvedValue([]),
    }));
    try {
      const mod = await import('../../src/server/services/tag-quality-metrics');
      await mod.getTagQualityMetrics('ti724', { subAccountIds: [] });
      const call = runTagCoverageMock.mock.calls[0]![0] as { subAccountIds?: readonly string[] };
      expect(call.subAccountIds).toBeUndefined();
    } finally {
      vi.doUnmock('../../src/server/services/tag-contract');
      vi.doUnmock('../../src/lib/fabric/queries/tag-coverage');
      vi.doUnmock('../../src/lib/fabric/queries/dimensions');
    }
  });
});
