import { describe, expect, it } from 'vitest';
import {
  buildMonthlyTagSpendQuery,
  buildDailyTagSpendQuery,
} from '@/lib/fabric/queries/tag-coverage-evolution';

describe('buildMonthlyTagSpendQuery', () => {
  it('genera SELECT contra monthly_spend_by_tag con billing_month', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Application_Service'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
    });
    expect(sql).toMatch(/FROM\s+monthly_spend_by_tag/i);
    expect(sql).toMatch(/billing_month\s+AS\s+period_start/i);
    expect(sql).toContain("'2026-01-01'");
    expect(sql).toContain("'2026-06-01'");
  });

  it('incluye bucket _untagged_ en filtro tag_key', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Application_Service'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
    });
    expect(sql).toMatch(/tag_key\s+IN\s*\([^)]*'_untagged_'/i);
    expect(sql).toContain("'Application_Service'");
  });

  it('filtra por sub cuando subAccountIds presente (1 sub → IN)', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Owner'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
      subAccountIds: ['sub-uuid-123'],
    });
    expect(sql).toContain("sub_account_id IN ('sub-uuid-123')");
  });

  it('produce IN con múltiples subAccountIds', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Owner'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
      subAccountIds: ['sub-a', 'sub-b'],
    });
    expect(sql).toContain("sub_account_id IN ('sub-a', 'sub-b')");
  });

  it('NO incluye filtro sub cuando subAccountIds ausente o vacío', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Owner'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
    });
    expect(sql).not.toMatch(/sub_account_id\s+IN/i);
  });

  it('rechaza key con caracteres unsafe', () => {
    expect(() =>
      buildMonthlyTagSpendQuery({
        contractKeys: ["bad'; DROP TABLE--"],
        startISO: '2026-01-01',
        endISO: '2026-06-01',
      }),
    ).toThrow(/Unsafe tag key/);
  });

  it('rechaza fecha inválida', () => {
    expect(() =>
      buildMonthlyTagSpendQuery({
        contractKeys: ['Owner'],
        startISO: 'no-fecha',
        endISO: '2026-06-01',
      }),
    ).toThrow(/YYYY-MM-DD/);
  });

  it('usa 1=1 / 1=0 en CASE WHEN, no TRUE/FALSE', () => {
    const sql = buildMonthlyTagSpendQuery({
      contractKeys: ['Owner'],
      startISO: '2026-01-01',
      endISO: '2026-06-01',
    });
    expect(sql).not.toMatch(/\bTRUE\b/);
    expect(sql).not.toMatch(/\bFALSE\b/);
  });
});

describe('buildDailyTagSpendQuery', () => {
  it('usa daily_spend_by_tag con charge_period_start', () => {
    const sql = buildDailyTagSpendQuery({
      contractKeys: ['Application_Service'],
      startISO: '2026-05-01',
      endISO: '2026-06-02',
    });
    expect(sql).toMatch(/FROM\s+daily_spend_by_tag/i);
    expect(sql).toMatch(/charge_period_start\s+AS\s+period_start/i);
  });
});
