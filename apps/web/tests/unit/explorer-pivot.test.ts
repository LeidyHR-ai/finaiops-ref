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
});
