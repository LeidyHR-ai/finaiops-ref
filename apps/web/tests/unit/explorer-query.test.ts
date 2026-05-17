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

  it('rechaza combinar tag dimensions con dimensiones no-tag (camino B pendiente)', async () => {
    const { runExplorerQuery } = await import('../../src/server/services/explorer');
    const q: ExplorerQuery = {
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [{ column: 'ServiceName', values: ['Compute'] }],
    };
    // Antes: SQL endpoint devolvía "Invalid column name 'ServiceName'" (críptico).
    // Ahora: error claro mencionando ServiceName + qué alternativas existen.
    await expect(runExplorerQuery(q)).rejects.toThrow(/ServiceName/);
    await expect(runExplorerQuery(q)).rejects.toThrow(/Subscription \(Id\/Name\) y Moneda/);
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
    expect(captured.sql[0]).toContain('FROM daily_spend_by_tag t LEFT JOIN');
    expect(captured.sql[0]).toContain('silver_focus_cost');
    expect(captured.sql[0]).toContain('sa.SubAccountName AS category');
    expect(captured.sql[0]).toContain("t.tag_key IN ('Application_Service')");
    expect(result.tableUsed).toBe('daily_spend_by_tag');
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
