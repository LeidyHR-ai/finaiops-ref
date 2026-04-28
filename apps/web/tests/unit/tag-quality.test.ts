import { describe, it, expect } from 'vitest';
import { computeScore } from '../../src/lib/tag-quality/score';
import { classifySpecificity } from '../../src/lib/tag-quality/specificity';
import { checkSprawl } from '../../src/lib/tag-quality/sprawl';
import { findNamingViolations } from '../../src/lib/tag-quality/naming';
import { normalize, similarity, preCluster } from '../../src/lib/tag-quality/consistency-algo';

describe('computeScore', () => {
  it('returns 100 for perfect input', () => {
    expect(
      computeScore({
        coveragePct: 100,
        consistencyVariations: 0,
        specificityIssues: 0,
        completenessRate: 100,
        sprawlAlerts: 0,
        namingViolations: 0,
        driftEvents: 0,
      }),
    ).toBe(100);
  });

  it('penalizes missing coverage proportionally', () => {
    const r = computeScore({
      coveragePct: 50,
      consistencyVariations: 0,
      specificityIssues: 0,
      completenessRate: 100,
      sprawlAlerts: 0,
      namingViolations: 0,
      driftEvents: 0,
    });
    expect(r).toBeGreaterThan(70);
    expect(r).toBeLessThan(95);
  });
});

describe('classifySpecificity', () => {
  it('flags placeholder values', () => {
    const r = classifySpecificity([
      { tag_value: 'tbd', resources: 5, cost: 100 },
      { tag_value: 'ProductionApp', resources: 50, cost: 5000 },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]?.reason).toBe('placeholder');
  });

  it('flags GUIDs', () => {
    const r = classifySpecificity([
      { tag_value: '550e8400-e29b-41d4-a716-446655440000', resources: 1, cost: 50 },
    ]);
    expect(r[0]?.reason).toBe('guid');
  });
});

describe('checkSprawl', () => {
  it('returns null below threshold', () => {
    const values = Array.from({ length: 20 }, (_, i) => ({ tag_value: `v${i}`, cost: 10 }));
    expect(checkSprawl({ tagKey: 'Owner', values })).toBeNull();
  });

  it('alerts above threshold', () => {
    const values = Array.from({ length: 60 }, (_, i) => ({ tag_value: `v${i}`, cost: 10 }));
    const r = checkSprawl({ tagKey: 'Owner', values });
    expect(r).not.toBeNull();
    expect(r?.uniqueValues).toBe(60);
  });
});

describe('findNamingViolations', () => {
  it('detects values not matching regex', () => {
    const r = findNamingViolations({
      tagKey: 'Application',
      regex: '^[a-z]+(-[a-z]+)*$',
      values: [
        { tag_value: 'erp-billing', cost: 1000 },
        { tag_value: 'ERP_Billing', cost: 500 },
        { tag_value: 'API', cost: 200 },
      ],
    });
    expect(r.map((v) => v.tag_value)).toEqual(['ERP_Billing', 'API']);
  });
});

describe('consistency-algo', () => {
  it('normalize handles case + separators', () => {
    expect(normalize('Cost-Center')).toBe('costcenter');
    expect(normalize('cost_center')).toBe('costcenter');
    expect(normalize('cost center')).toBe('costcenter');
  });

  it('similarity returns 1 for case/separator variations', () => {
    expect(similarity('Prod', 'PROD')).toBe(1);
    expect(similarity('cost-center', 'cost_center')).toBe(1);
  });

  it('preCluster groups case-only variations together', () => {
    const r = preCluster([
      { value: 'production', resources: 342, cost: 8200 },
      { value: 'Production', resources: 89, cost: 2100 },
      { value: 'prod', resources: 45, cost: 1400 },
      { value: 'Prod', resources: 23, cost: 500 },
      { value: 'staging', resources: 12, cost: 200 },
    ]);
    // Algorithm should group {production, Production} and {prod, Prod} as separate clusters.
    // The semantic union (prod ↔ production) is the LLM's job in the next step.
    const productionCluster = r.find((c) => c.members.some((m) => m.value === 'production'));
    expect(productionCluster?.members.map((m) => m.value)).toEqual(
      expect.arrayContaining(['production', 'Production']),
    );
    const prodCluster = r.find(
      (c) =>
        c.members.some((m) => m.value === 'prod') &&
        !c.members.some((m) => m.value === 'production'),
    );
    expect(prodCluster?.members.map((m) => m.value)).toEqual(
      expect.arrayContaining(['prod', 'Prod']),
    );
    // staging is alone, should not appear as a cluster.
    expect(r.find((c) => c.members.some((m) => m.value === 'staging'))).toBeUndefined();
  });
});
