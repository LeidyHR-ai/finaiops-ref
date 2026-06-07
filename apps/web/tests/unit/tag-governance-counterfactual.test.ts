import { describe, it, expect, vi, beforeEach } from 'vitest';

// Sprint 2.5 (M19): unit tests for buildOverrideCounterfactualQuery +
// getOverrideCounterfactual. Mockean fabricQuery para asertar la forma del
// SQL y comportamiento de NULL → 0.

const fabricQueryMock = vi.fn();
vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: (sql: string) => fabricQueryMock(sql),
}));

import {
  buildOverrideCounterfactualQuery,
  getOverrideCounterfactual,
} from '../../src/lib/fabric/queries/tag-governance';

beforeEach(() => {
  fabricQueryMock.mockReset();
});

describe('buildOverrideCounterfactualQuery — Sprint 2.5 (M19)', () => {
  const baseArgs = {
    subAccountId: '11111111-2222-3333-4444-555555555555',
    exemptKey: 'Owner',
    monthStartISO: '2026-06-01',
    monthEndISO: '2026-07-01',
  };

  it('con otherRequiredKeys.length === 0 → condición colapsa a NOT(presence exempt)', () => {
    const sql = buildOverrideCounterfactualQuery({
      ...baseArgs,
      otherRequiredKeys: [],
    });
    expect(sql).toContain('SUM(CASE WHEN NOT ((');
    expect(sql).toContain("JSON_VALUE(s.Tags_json, '$.Owner')");
    expect(sql).toContain('AS delta');
    // Sin AND extra — el AND vacío rompería el SQL.
    expect(sql).not.toMatch(/NOT \([^)]+\) AND \(\)/);
    expect(sql).toContain("s.ChargePeriodStart >= '2026-06-01'");
    expect(sql).toContain("s.ChargePeriodStart < '2026-07-01'");
    expect(sql).toContain("s.SubAccountId = '11111111-2222-3333-4444-555555555555'");
  });

  it('con otherRequiredKeys de varios elementos → AND-join de presencias', () => {
    const sql = buildOverrideCounterfactualQuery({
      ...baseArgs,
      otherRequiredKeys: ['Environment', 'Application_Service'],
    });
    // Cada key se proyecta con isKeyPresentNonEmptyExpr.
    expect(sql).toContain("JSON_VALUE(s.Tags_json, '$.Environment')");
    expect(sql).toContain("JSON_VALUE(s.Tags_json, '$.Application_Service')");
    expect(sql).toContain("JSON_VALUE(s.Tags_json, '$.Owner')");
    // Forma: la presencia exempt está negada con NOT(...) y los otherRequired
    // se AND-join entre sí, todo dentro del CASE WHEN. Validamos shape
    // chequeando ambos lados separados por " AND " sin doble (())()-vacío.
    expect(sql).toContain('SUM(CASE WHEN NOT ((');
    expect(sql).toContain(') AND ((');
    expect(sql).toMatch(/\)\) AND \(\(.+ AND .+\)\) THEN BilledCost/);
  });

  it('escapa SubAccountId con escapeSqlString (single-quotes doblados)', () => {
    const sql = buildOverrideCounterfactualQuery({
      ...baseArgs,
      subAccountId: "evil'-or-1=1--",
      otherRequiredKeys: [],
    });
    // El escape duplica la single-quote.
    expect(sql).toContain("s.SubAccountId = 'evil''-or-1=1--'");
  });

  it('rechaza monthStartISO con shape inválido', () => {
    expect(() =>
      buildOverrideCounterfactualQuery({
        ...baseArgs,
        monthStartISO: '2026/06/01',
        otherRequiredKeys: [],
      }),
    ).toThrow(/monthStartISO/);
  });

  it('rechaza exemptKey con chars peligrosos (via assertTagKeySafe)', () => {
    expect(() =>
      buildOverrideCounterfactualQuery({
        ...baseArgs,
        exemptKey: "Owner'; DROP TABLE--",
        otherRequiredKeys: [],
      }),
    ).toThrow(/Unsafe tag key/);
  });

  it('rechaza otherRequiredKeys con chars peligrosos', () => {
    expect(() =>
      buildOverrideCounterfactualQuery({
        ...baseArgs,
        otherRequiredKeys: ['ok', 'bad key with space'],
      }),
    ).toThrow(/Unsafe tag key/);
  });
});

describe('getOverrideCounterfactual — Sprint 2.5 (M19)', () => {
  it('devuelve Number(rows[0].delta) cuando Fabric responde', async () => {
    fabricQueryMock.mockResolvedValue([{ delta: 1234.56 }]);
    const result = await getOverrideCounterfactual({
      subAccountId: 'sub-a',
      exemptKey: 'Owner',
      otherRequiredKeys: ['Environment'],
      monthStartISO: '2026-06-01',
      monthEndISO: '2026-07-01',
    });
    expect(result).toBe(1234.56);
    expect(fabricQueryMock).toHaveBeenCalledTimes(1);
  });

  it('devuelve 0 cuando Fabric responde con SUM=NULL (sub sin gasto)', async () => {
    fabricQueryMock.mockResolvedValue([{ delta: null }]);
    const result = await getOverrideCounterfactual({
      subAccountId: 'sub-a',
      exemptKey: 'Owner',
      otherRequiredKeys: [],
      monthStartISO: '2026-06-01',
      monthEndISO: '2026-07-01',
    });
    expect(result).toBe(0);
  });

  it('devuelve 0 cuando rows está vacío', async () => {
    fabricQueryMock.mockResolvedValue([]);
    const result = await getOverrideCounterfactual({
      subAccountId: 'sub-a',
      exemptKey: 'Owner',
      otherRequiredKeys: [],
      monthStartISO: '2026-06-01',
      monthEndISO: '2026-07-01',
    });
    expect(result).toBe(0);
  });
});
