import { describe, expect, it } from 'vitest';
import { pivotForChart, pivotForTable } from '@/server/services/explorer';

describe('explorer pivot transformations', () => {
  it('pivotForChart returns one row per period with one key per category', () => {
    const rows = [
      { period: '2026-05-01', category: 'A', total: 10 },
      { period: '2026-05-01', category: 'B', total: 20 },
      { period: '2026-05-02', category: 'A', total: 15 },
    ];
    const out = pivotForChart(rows, ['A', 'B']);
    expect(out).toEqual([
      { period: '2026-05-01', A: 10, B: 20 },
      { period: '2026-05-02', A: 15, B: 0 },
    ]);
  });

  it('pivotForTable returns rows with period, per-category columns, and Total', () => {
    const rows = [
      { period: '2026-05-01', category: 'A', total: 10 },
      { period: '2026-05-01', category: 'B', total: 20 },
    ];
    const out = pivotForTable(rows, ['A', 'B']);
    expect(out).toEqual([{ period: '2026-05-01', A: 10, B: 20, Total: 30 }]);
  });

  it('handles null category (no group-by) — single Total column', () => {
    const rows = [
      { period: '2026-05-01', category: null, total: 100 },
      { period: '2026-05-02', category: null, total: 80 },
    ];
    const out = pivotForTable(rows, []);
    expect(out).toEqual([
      { period: '2026-05-01', Total: 100 },
      { period: '2026-05-02', Total: 80 },
    ]);
  });

  it('drops categories not in the declared set (Top-N filter use case)', () => {
    const rows = [
      { period: '2026-05-01', category: 'A', total: 10 },
      { period: '2026-05-01', category: 'B', total: 20 },
      { period: '2026-05-01', category: 'C', total: 5 }, // not in declared categories
    ];
    const out = pivotForChart(rows, ['A', 'B']);
    expect(out).toEqual([{ period: '2026-05-01', A: 10, B: 20 }]);
    expect(out[0]).not.toHaveProperty('C');
  });

  it('capTopCategories keeps top N by total, lumps rest into "Otras categorías"', async () => {
    const { capTopCategories } = await import('@/server/services/explorer');
    const rows = [
      { period: '2026-05-01', category: 'A', total: 100 },
      { period: '2026-05-01', category: 'B', total: 80 },
      { period: '2026-05-01', category: 'C', total: 60 },
      { period: '2026-05-01', category: 'D', total: 40 },
      { period: '2026-05-01', category: 'E', total: 20 },
    ];
    const { rows: out, categories } = capTopCategories(rows, ['A', 'B', 'C', 'D', 'E'], 3);
    expect(categories).toEqual(['A', 'B', 'C', 'Otras categorías']);
    expect(out.find((r) => r.category === 'Otras categorías')?.total).toBe(60); // D(40) + E(20)
  });
});
