import { describe, it, expect } from 'vitest';
import { buildQuickWinsQuery } from '../../src/lib/fabric/queries/tag-quick-wins';

describe('buildQuickWinsQuery', () => {
  it('groups by ServiceCategory and limits to 5 with at least one missing required key', () => {
    const sql = buildQuickWinsQuery({
      requiredKeys: ['Application_Service', 'Environment'],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(sql).toContain('ServiceCategory');
    expect(sql).toContain('TOP 5');
    expect(sql).toContain('Application_Service');
    expect(sql).toContain('Environment');
    expect(sql).toContain("ChargePeriodStart >= '2026-05-01'");
  });

  it('includes AND < upper-bound clause for cross-month safety', () => {
    const sql = buildQuickWinsQuery({
      requiredKeys: ['Application_Service'],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(sql).toContain(
      "ChargePeriodStart >= '2026-05-01' AND s.ChargePeriodStart < '2026-06-01'",
    );
  });

  it('returns simpler query when no required keys', () => {
    const sql = buildQuickWinsQuery({
      requiredKeys: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(sql).toContain('0 AS cost_missing');
  });

  it('rejects unsafe key names', () => {
    expect(() =>
      buildQuickWinsQuery({
        requiredKeys: ["evil'"],
        monthStartISO: '2026-05-01',
        monthEndISO: '2026-06-01',
      }),
    ).toThrow();
  });

  it('rejects invalid monthEndISO format', () => {
    expect(() =>
      buildQuickWinsQuery({
        requiredKeys: [],
        monthStartISO: '2026-05-01',
        monthEndISO: 'not-a-date',
      }),
    ).toThrow(/monthEndISO debe ser YYYY-MM-DD/);
  });
});
