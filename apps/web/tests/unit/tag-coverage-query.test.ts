import { describe, it, expect, vi } from 'vitest';
import { buildTagCoverageQuery } from '../../src/lib/fabric/queries/tag-coverage';

describe('buildTagCoverageQuery', () => {
  const contractKeys = [
    { name: 'Application_Service', isRequired: true },
    { name: 'Environment', isRequired: true },
    { name: 'CostCenter', isRequired: false },
  ];
  const canonicalValues = [
    { keyName: 'Environment', valueName: 'prod' },
    { keyName: 'Environment', valueName: 'dev' },
  ];

  it('only requires keys flagged isRequired', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(sql).toContain('Application_Service');
    expect(sql).toContain('Environment');
    // CostCenter is not required; it must NOT appear inside the cost_covered CASE WHEN predicate.
    // We locate the predicate by splitting on the known label suffix.
    const costCoveredIdx = sql.indexOf('AS cost_covered');
    expect(costCoveredIdx).toBeGreaterThan(-1);
    // Walk backwards from 'AS cost_covered' to find the matching 'SUM(CASE WHEN '
    const upToCovered = sql.slice(0, costCoveredIdx);
    const lastCaseWhen = upToCovered.lastIndexOf('SUM(CASE WHEN ');
    expect(lastCaseWhen).toBeGreaterThan(-1);
    const predicate = upToCovered.slice(lastCaseWhen + 'SUM(CASE WHEN '.length).trimEnd();
    // Remove trailing ' THEN BilledCost ELSE 0 END) ' if present
    const cleanPredicate = predicate.replace(/\s*THEN BilledCost ELSE 0 END\)\s*$/, '');
    // CostCenter is not required; it must not appear in the coverage predicate
    expect(cleanPredicate).not.toContain('CostCenter');
  });

  it('filters by month start', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(sql).toContain("ChargePeriodStart >= '2026-05-01'");
  });

  it('includes AND < upper-bound clause for cross-month safety', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(sql).toContain(
      "ChargePeriodStart >= '2026-05-01' AND s.ChargePeriodStart < '2026-06-01'",
    );
  });

  // Regression test 2026-06-02: si el contrato tiene keys pero NINGUNA es
  // required, `requiredClauses = ''` y el fallback iba a 'TRUE'. T-SQL en
  // Fabric rechaza `WHEN TRUE` con error 4145 ("non-boolean type in context
  // where a condition is expected"). El SQL debe usar `1 = 1` en su lugar.
  // Bug original crasheó toda la sección /tag-quality/* (digest 2408215426).
  it('no required keys: cost_covered usa `1 = 1` (no `TRUE`, que T-SQL rechaza)', () => {
    const sql = buildTagCoverageQuery({
      contractKeys: [
        { name: 'Application_Service', isRequired: false },
        { name: 'Environment', isRequired: false },
      ],
      canonicalValues: [],
      subOverrides: [],
      monthStartISO: '2026-06-01',
      monthEndISO: '2026-07-01',
    });
    expect(sql).toContain('SUM(CASE WHEN 1 = 1 THEN BilledCost ELSE 0 END) AS cost_covered');
    // Defensivo: el bug-mode anterior NO debe volver.
    expect(sql).not.toContain('SUM(CASE WHEN TRUE THEN BilledCost');
  });

  it('rejects invalid monthEndISO format', () => {
    expect(() =>
      buildTagCoverageQuery({
        contractKeys,
        canonicalValues,
        subOverrides: [],
        monthStartISO: '2026-05-01',
        monthEndISO: '2026-6-1',
      }),
    ).toThrow(/monthEndISO debe ser YYYY-MM-DD/);
  });

  it('respects sub overrides — afloja key for specific sub', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [
        { subAccountId: 'sub-pruebas', keyName: 'Environment', aflojaRequerida: true },
      ],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    // Verify the OR clause structure that loosens the required key for the specific sub
    expect(sql).toContain("s.SubAccountId IN ('sub-pruebas')");
  });

  it('rejects unsafe key names', () => {
    expect(() =>
      buildTagCoverageQuery({
        contractKeys: [{ name: 'evil"; DROP TABLE', isRequired: true }],
        canonicalValues: [],
        subOverrides: [],
        monthStartISO: '2026-05-01',
        monthEndISO: '2026-06-01',
      }),
    ).toThrow(/unsafe tag key/i);
  });

  it('escapes canonical value strings (single quote)', () => {
    const sql = buildTagCoverageQuery({
      contractKeys: [{ name: 'Owner', isRequired: true }],
      canonicalValues: [{ keyName: 'Owner', valueName: "O'Brien" }],
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(sql).toContain("'O''Brien'");
  });

  it('produces valid SQL when contractKeys is empty', () => {
    const sql = buildTagCoverageQuery({
      contractKeys: [],
      canonicalValues: [],
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    // must NOT contain a double-comma after SubAccountId
    expect(sql).not.toMatch(/SubAccountId,\s*,/);
    // must still have cost_covered and cost_total columns
    expect(sql).toContain('cost_covered');
    expect(sql).toContain('cost_total');
  });

  it('filters by subAccountId when provided', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
      subAccountIds: ['sub-pruebas'],
    });
    expect(sql).toContain("s.SubAccountId IN ('sub-pruebas')");
  });

  it('escapes single quote in subAccountIds', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
      subAccountIds: ["sub-O'Brien"],
    });
    expect(sql).toContain("s.SubAccountId IN ('sub-O''Brien')");
  });

  it('produces IN clause with multiple subAccountIds', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
      subAccountIds: ['sub-a', 'sub-b', 'sub-c'],
    });
    expect(sql).toContain("s.SubAccountId IN ('sub-a', 'sub-b', 'sub-c')");
  });

  it('omits sub filter when subAccountId is undefined', () => {
    const sql = buildTagCoverageQuery({
      contractKeys,
      canonicalValues,
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(sql).not.toContain('s.SubAccountId =');
  });
});

describe('runTagCoverage', () => {
  it('passes built SQL to fabricQuery and returns typed rows', async () => {
    vi.resetModules();
    const mockRow = {
      SubAccountId: 'sub-a',
      cost_present_Environment: 100,
      cost_canonical_Environment: 80,
      cost_covered: 90,
      cost_total: 120,
    };
    const fabricQueryMock = vi.fn().mockResolvedValue([mockRow]);
    vi.doMock('../../src/lib/fabric/pool', () => ({ fabricQuery: fabricQueryMock }));
    const mod = await import('../../src/lib/fabric/queries/tag-coverage');
    const rows = await mod.runTagCoverage({
      contractKeys: [{ name: 'Environment', isRequired: true }],
      canonicalValues: [{ keyName: 'Environment', valueName: 'prod' }],
      subOverrides: [],
      monthStartISO: '2026-05-01',
      monthEndISO: '2026-06-01',
    });
    expect(fabricQueryMock).toHaveBeenCalledOnce();
    expect(rows[0]!.SubAccountId).toBe('sub-a');
    vi.doUnmock('../../src/lib/fabric/pool');
  });
});

describe('buildSingleKeyCoverageQuery', () => {
  it('produces SQL with tag_key filter + sub filter + month range', async () => {
    const { buildSingleKeyCoverageQuery } =
      await import('../../src/lib/fabric/queries/tag-coverage');
    const sql = buildSingleKeyCoverageQuery({
      keyName: 'Department',
      monthStartISO: '2026-05-01',
      subAccountIds: ['sub-x'],
    });
    // tag_key filter: IN (keyName, '_untagged_') para separar presente/untagged
    expect(sql).toContain("tag_key IN ('Department', '_untagged_')");
    expect(sql).toContain("billing_month = '2026-05-01'");
    expect(sql).toContain("sub_account_id IN ('sub-x')");
  });

  it('omits sub filter when subAccountId not provided', async () => {
    const { buildSingleKeyCoverageQuery } =
      await import('../../src/lib/fabric/queries/tag-coverage');
    const sql = buildSingleKeyCoverageQuery({
      keyName: 'Department',
      monthStartISO: '2026-05-01',
    });
    expect(sql).not.toContain('sub_account_id =');
  });

  it('escapes single quote in keyName', async () => {
    const { buildSingleKeyCoverageQuery } =
      await import('../../src/lib/fabric/queries/tag-coverage');
    // keyName con caracteres unsafe → debería tirar (mismos guards que el resto)
    expect(() =>
      buildSingleKeyCoverageQuery({
        keyName: "Dept'; DROP",
        monthStartISO: '2026-05-01',
      }),
    ).toThrow();
  });
});
