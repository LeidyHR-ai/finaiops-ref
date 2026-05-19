import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExplorerQuery } from '@/lib/explorer/types';

const captured: { sql: string[] } = { sql: [] };

vi.mock('../../src/lib/fabric/pool', () => ({
  fabricQuery: vi.fn(async (q: string) => {
    captured.sql.push(q);
    return [];
  }),
}));

const today = new Date('2026-05-12T12:00:00Z');

beforeEach(() => {
  captured.sql = [];
  vi.useFakeTimers();
  vi.setSystemTime(today);
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('runExplorerQuery — table routing', () => {
  it('uses daily_spend_fact for last-30-days + ServiceName group + Subscription filter', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'ServiceName',
      filters: [{ column: 'SubAccountId', values: ['sub-a'] }],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM daily_spend_fact');
    expect(captured.sql[0]).toContain('service_name AS category');
    expect(captured.sql[0]).toContain("sub_account_id IN ('sub-a')");
    expect(captured.sql[0]).toContain('SUM(effective_cost)');
    expect(result.tableUsed).toBe('daily_spend_fact');
  });

  it('falls back to silver_focus_cost when groupBy is not in gold (e.g. ResourceType)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'ResourceType',
      filters: [],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql).toHaveLength(1);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain('ResourceType AS category');
    expect(captured.sql[0]).toContain('SUM(EffectiveCost)');
    expect(captured.sql[0]).toContain("ChargePeriodStart >= '2026-04-12'");
    expect(result.tableUsed).toBe('silver_focus_cost');
  });

  it('falls back to silver_focus_cost for ranges > 90 days', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2025-01-01T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'BilledCost',
      groupBy: 'ServiceName',
      filters: [],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain('SUM(BilledCost)');
    expect(result.tableUsed).toBe('silver_focus_cost');
  });

  it('routes monthly + tag_key groupBy to monthly_spend_by_tag', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-01-01T00:00:00Z'),
      to: new Date('2026-05-01T00:00:00Z'),
      granularity: 'month',
      metric: 'EffectiveCost',
      groupBy: 'tag_key',
      filters: [],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM monthly_spend_by_tag');
    // category wrapper: bucket '_untagged_' se renderiza como '(untagged)'.
    expect(captured.sql[0]).toMatch(
      /CASE WHEN tag_key = '_untagged_' THEN '\(untagged\)' ELSE tag_key END AS category/,
    );
    expect(captured.sql[0]).toContain('SUM(effective_cost)');
    expect(result.tableUsed).toBe('monthly_spend_by_tag');
  });

  it('routes daily + tag_value groupBy to daily_spend_by_tag (35-day window)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [{ column: 'tag_key', values: ['Application_Service'] }],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM daily_spend_by_tag');
    // category wrapper: bucket untagged → '(untagged)' aunque tag_value sea ''
    expect(captured.sql[0]).toMatch(
      /CASE WHEN tag_key = '_untagged_' THEN '\(untagged\)' ELSE tag_value END AS category/,
    );
    expect(captured.sql[0]).toContain("tag_key IN ('Application_Service')");
    expect(result.tableUsed).toBe('daily_spend_by_tag');
  });

  it('routes monthly + gold dimension to monthly_spend_fact', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-01-01T00:00:00Z'),
      to: new Date('2026-05-01T00:00:00Z'),
      granularity: 'month',
      metric: 'BilledCost',
      groupBy: 'ServiceCategory',
      filters: [],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM monthly_spend_fact');
    expect(result.tableUsed).toBe('monthly_spend_fact');
  });

  it('rechaza el singleton "Tags" como column (reemplazado por tag_key/tag_value)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'Tags',
      filters: [],
    };
    await expect(runExplorerQuery(q)).rejects.toThrow(/not in FOCUS/i);
  });

  it('rechaza tag + non-tag sin tag_key específico (camino B requiere saber qué key extraer)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [{ column: 'ServiceName', values: ['Compute'] }],
    };
    // Camino B (2026-05-18) shipped — pero requiere tag_key específico para
    // saber qué key extraer de Tags_json. Sin eso, error útil con guidance.
    await expect(runExplorerQuery(q)).rejects.toThrow(/Tag — Dimensión/);
    await expect(runExplorerQuery(q)).rejects.toThrow(/Application_Service/);
  });

  it('camino B: filter tag_key+tag_value específico + groupBy non-tag → silver con JSON_VALUE', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [
        { column: 'tag_key', values: ['Application_Service'] },
        { column: 'tag_value', values: ['AI-Testing'] },
      ],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain("JSON_VALUE(Tags_json, '$.Application_Service')");
    expect(captured.sql[0]).toContain("IN ('AI-Testing')");
    expect(captured.sql[0]).toContain('x_ResourceGroupName AS category');
    expect(result.tableUsed).toBe('silver_focus_cost');
  });

  it('camino B: filter tag_key sin tag_value + groupBy non-tag → silver con JSON_VALUE IS NOT NULL', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [{ column: 'tag_key', values: ['Application_Service'] }],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain("JSON_VALUE(Tags_json, '$.Application_Service') IS NOT NULL");
    expect(result.tableUsed).toBe('silver_focus_cost');
  });

  it('camino B: groupBy=tag_value + filter tag_key + filter non-tag → silver con JSON_VALUE en groupBy', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [
        { column: 'tag_key', values: ['Application_Service'] },
        { column: 'ServiceName', values: ['Microsoft.Compute'] },
      ],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain(
      "COALESCE(JSON_VALUE(Tags_json, '$.Application_Service'), '(untagged)')",
    );
    expect(captured.sql[0]).toContain("ServiceName IN ('Microsoft.Compute')");
    expect(result.tableUsed).toBe('silver_focus_cost');
  });

  it('camino B: rechaza tag_key con caracteres no soportados (SQL injection guard)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [{ column: 'tag_key', values: ["foo'); DROP TABLE x;--"] }],
    };
    await expect(runExplorerQuery(q)).rejects.toThrow(/caracteres no soportados/);
  });

  it('camino B: rechaza tag_key con MÚLTIPLES valores (necesita 1 solo para JSON path)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [{ column: 'tag_key', values: ['Application_Service', 'Environment'] }],
    };
    // Multi-tag_key + dim non-tag NO está soportado (requeriría OPENJSON
    // cross-apply). El usuario tiene que elegir UN tag_key específico.
    await expect(runExplorerQuery(q)).rejects.toThrow(/Tag — Dimensión/);
  });

  it('tag-only: tag_key=_untagged_ + filter tag_value + groupBy tag_value → rechazado tempranamente', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [
        { column: 'tag_key', values: ['_untagged_'] },
        { column: 'tag_value', values: ['AI-Testing'] },
      ],
    };
    // Antes del fix round 3, este caso pasaba por canServeFromTagTables y
    // buildTagSql generaba 0 filas silenciosamente. Ahora el check temprano
    // (antes del routing) rechaza con mensaje útil sin importar la ruta.
    await expect(runExplorerQuery(q)).rejects.toThrow(/no aplica/);
  });

  it('camino B: tag_key=_untagged_ + filter tag_value es rechazado (contrato incoherente)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [
        { column: 'tag_key', values: ['_untagged_'] },
        { column: 'tag_value', values: ['AI-Testing'] },
      ],
    };
    // Las filas untagged no tienen tag_value — aplicar el filter sería
    // ignorarlo silenciosamente. Error explícito en su lugar.
    await expect(runExplorerQuery(q)).rejects.toThrow(/no aplica/);
  });

  it('camino B: tag_key=_untagged_ + groupBy non-tag usa UNTAGGED_PREDICATE', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [{ column: 'tag_key', values: ['_untagged_'] }],
    };
    const result = await runExplorerQuery(q);
    // El SQL debe usar el predicado de tags vacíos, NO JSON_VALUE(... $._untagged_).
    expect(captured.sql[0]).toContain('Tags_json IS NULL');
    expect(captured.sql[0]).not.toContain("'$._untagged_'");
    expect(captured.sql[0]).toContain('x_ResourceGroupName AS category');
    expect(result.tableUsed).toBe('silver_focus_cost');
  });

  it('camino B: tag_key=_untagged_ + groupBy tag_value devuelve categoría única "(untagged)"', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [{ column: 'tag_key', values: ['_untagged_'] }],
    };
    const result = await runExplorerQuery(q);
    // Camino A (tag-only) — sigue yendo a tag tables, NO a silver.
    expect(result.tableUsed).toBe('daily_spend_by_tag');
  });

  it('acepta tag dimensions combinados con SubAccountName via LEFT JOIN con silver', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'SubAccountName',
      filters: [{ column: 'tag_key', values: ['Application_Service'] }],
    };
    const result = await runExplorerQuery(q);
    // Post-2026-05-18: JOIN contra dim_sub_account (gold table, refresh
    // diario), ya no contra subquery sobre silver_focus_cost.
    expect(captured.sql[0]).toContain('FROM daily_spend_by_tag t LEFT JOIN dim_sub_account sa');
    expect(captured.sql[0]).toMatch(
      /COALESCE\(sa\.sub_account_name, t\.sub_account_id\) AS category/,
    );
    expect(captured.sql[0]).not.toContain('silver_focus_cost');
    expect(captured.sql[0]).toContain("t.tag_key IN ('Application_Service')");
    expect(result.tableUsed).toBe('daily_spend_by_tag');
  });

  it('buildTagSql: sub name lookup via dim_sub_account (sin scan a silver)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2025-01-01T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'month',
      metric: 'EffectiveCost',
      groupBy: 'SubAccountName',
      filters: [{ column: 'tag_key', values: ['Application_Service'] }],
    };
    await runExplorerQuery(q);
    // Post-2026-05-18: el lookup va a dim_sub_account, NO a silver con
    // subquery MAX(name) GROUP BY. Ya no hay riesgo de timeout 30s.
    expect(captured.sql[0]).toContain('LEFT JOIN dim_sub_account sa');
    expect(captured.sql[0]).not.toMatch(/silver_focus_cost/);
    expect(captured.sql[0]).not.toMatch(/MAX\(SubAccountName\)/);
    expect(captured.sql[0]).not.toMatch(/DATEADD\(day, -90/);
  });

  it('acepta tag dimensions combinados con SubAccountId (mapeado a sub_account_id)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [
        { column: 'tag_key', values: ['Application_Service'] },
        { column: 'SubAccountId', values: ['sub-a'] },
      ],
    };
    const result = await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM daily_spend_by_tag');
    expect(captured.sql[0]).toContain("tag_key IN ('Application_Service')");
    expect(captured.sql[0]).toContain("sub_account_id IN ('sub-a')");
    expect(result.tableUsed).toBe('daily_spend_by_tag');
  });

  it('rejects non-FOCUS columns in groupBy', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'NotAColumn',
      filters: [],
    };
    await expect(runExplorerQuery(q)).rejects.toThrow(/FOCUS/i);
  });

  it('rejects unknown metric at runtime even if type would say otherwise', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day' as const,
      metric: 'ListCost' as 'EffectiveCost',
      groupBy: 'ServiceName',
      filters: [],
    };
    await expect(runExplorerQuery(q)).rejects.toThrow(/not allowed/i);
  });

  it('silver fallback preserves PascalCase for filter columns', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'ResourceType',
      filters: [{ column: 'ChargeCategory', values: ['Usage'] }],
    };
    await runExplorerQuery(q);
    expect(captured.sql[0]).toContain("ChargeCategory IN ('Usage')");
  });

  it('uses DATETRUNC(week, ...) when granularity is week (daily gold)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'week',
      metric: 'EffectiveCost',
      groupBy: 'ServiceName',
      filters: [],
    };
    await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('DATETRUNC(week, charge_period_start)');
  });

  it('uses DATETRUNC(week, ...) when granularity is week (silver fallback)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'week',
      metric: 'EffectiveCost',
      groupBy: 'ResourceType',
      filters: [],
    };
    await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('DATETRUNC(week, ChargePeriodStart)');
  });

  it('uses DATETRUNC(month, ...) when granularity is month + non-gold dimension (silver)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-01-01T00:00:00Z'),
      to: new Date('2026-05-01T00:00:00Z'),
      granularity: 'month',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [],
    };
    await runExplorerQuery(q);
    expect(captured.sql[0]).toContain('FROM silver_focus_cost');
    expect(captured.sql[0]).toContain('DATETRUNC(month, ChargePeriodStart)');
    expect(captured.sql[0]).toContain('x_ResourceGroupName AS category');
  });
});
