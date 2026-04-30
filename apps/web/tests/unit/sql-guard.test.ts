import { describe, it, expect } from 'vitest';
import { guardSql } from '../../src/lib/sql-guard';

describe('guardSql', () => {
  it('rejects DROP', () => {
    expect(guardSql('DROP TABLE users', { target: 'app' })).toMatchObject({ ok: false });
  });

  it('rejects unknown table', () => {
    expect(guardSql('SELECT * FROM secrets', { target: 'app' })).toMatchObject({ ok: false });
  });

  it('rejects xp_cmdshell', () => {
    expect(
      guardSql("SELECT 1 FROM monthly_spend_fact; EXEC xp_cmdshell 'whoami'", {
        target: 'fabric',
      }),
    ).toMatchObject({ ok: false });
  });

  it('rejects the removed v_focus_cost view', () => {
    expect(guardSql('SELECT TOP 10 * FROM v_focus_cost', { target: 'fabric' })).toMatchObject({
      ok: false,
    });
  });

  it('accepts valid SELECT and injects TOP for fabric', () => {
    const r = guardSql('SELECT service_name FROM monthly_spend_fact', { target: 'fabric' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.sql).toMatch(/SELECT TOP/);
  });

  it('accepts monthly_carbon_per_spend as a current Fabric gold table', () => {
    const r = guardSql('SELECT billing_month FROM monthly_carbon_per_spend', {
      target: 'fabric',
    });
    expect(r.ok).toBe(true);
  });

  it('accepts valid SELECT and injects LIMIT for app', () => {
    const r = guardSql('SELECT name FROM dashboards', { target: 'app' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.sql).toMatch(/LIMIT/);
  });
});
