import { describe, it, expect } from 'vitest';
import { parseExplorerQuery } from '@/lib/explorer/parse';

describe('parseExplorerQuery — groupBy semantics', () => {
  it('gb ausente → default SubAccountName', () => {
    const q = parseExplorerQuery({});
    expect(q.groupBy).toBe('SubAccountName');
  });

  it('gb="" (string vacío) → null (sin breakdown)', () => {
    const q = parseExplorerQuery({ gb: '' });
    expect(q.groupBy).toBeNull();
  });

  it('gb=col válida → ese col', () => {
    const q = parseExplorerQuery({ gb: 'ServiceName' });
    expect(q.groupBy).toBe('ServiceName');
  });

  it('gb=col inválida → null (no defaultea para no engañar al usuario)', () => {
    const q = parseExplorerQuery({ gb: 'NotAColumn' });
    expect(q.groupBy).toBeNull();
  });
});

describe('parseExplorerQuery — safeFilters validation', () => {
  it('filter con values vacío → filtrado', () => {
    const q = parseExplorerQuery({
      filters: JSON.stringify([{ column: 'ServiceName', values: [] }]),
    });
    expect(q.filters).toEqual([]);
  });

  it('filter con value no-string → filtrado', () => {
    const q = parseExplorerQuery({
      filters: JSON.stringify([{ column: 'ServiceName', values: [1, 2] }]),
    });
    expect(q.filters).toEqual([]);
  });

  it('filter con value string vacío → filtrado', () => {
    const q = parseExplorerQuery({
      filters: JSON.stringify([{ column: 'ServiceName', values: ['Compute', ''] }]),
    });
    // values.every(v => v.length > 0) descarta el filter entero si trae un ''
    expect(q.filters).toEqual([]);
  });

  it('filter con column no-FOCUS → filtrado', () => {
    const q = parseExplorerQuery({
      filters: JSON.stringify([{ column: 'NotAColumn', values: ['x'] }]),
    });
    expect(q.filters).toEqual([]);
  });

  it('filter válido pasa intacto', () => {
    const q = parseExplorerQuery({
      filters: JSON.stringify([{ column: 'ServiceName', values: ['Compute', 'Storage'] }]),
    });
    expect(q.filters).toEqual([{ column: 'ServiceName', values: ['Compute', 'Storage'] }]);
  });
});

describe('parseExplorerQuery — safeFilters defensive limits', () => {
  it('descarta filter con value de longitud excesiva (>256 chars)', () => {
    const huge = 'x'.repeat(300);
    const q = parseExplorerQuery({
      filters: JSON.stringify([{ column: 'ServiceName', values: ['Compute', huge] }]),
    });
    expect(q.filters).toEqual([]);
  });

  it('descarta filter con values > 200 elementos', () => {
    const tooMany = Array.from({ length: 201 }, (_, i) => `v${i}`);
    const q = parseExplorerQuery({
      filters: JSON.stringify([{ column: 'ServiceName', values: tooMany }]),
    });
    expect(q.filters).toEqual([]);
  });

  it('trunca a 20 filters cuando se reciben más', () => {
    const many = Array.from({ length: 25 }, () => ({
      column: 'ServiceName',
      values: ['x'],
    }));
    const q = parseExplorerQuery({ filters: JSON.stringify(many) });
    expect(q.filters.length).toBe(20);
  });

  it('descarta JSON string > 64KB', () => {
    const huge = 'x'.repeat(70 * 1024);
    const q = parseExplorerQuery({
      filters: JSON.stringify([{ column: 'ServiceName', values: [huge] }]),
    });
    // JSON length > 64KB → safeFilters retorna [] sin parsear.
    expect(q.filters).toEqual([]);
  });
});

describe('parseExplorerQuery — subs scope injection', () => {
  it('?subs=a,b se inyecta como filter SubAccountId', () => {
    const q = parseExplorerQuery({ subs: 'a,b' });
    const subFilter = q.filters.find((f) => f.column === 'SubAccountId');
    expect(subFilter).toBeDefined();
    expect(subFilter!.values).toEqual(['a', 'b']);
  });

  it('?subs vacío no agrega filter', () => {
    const q = parseExplorerQuery({ subs: '' });
    expect(q.filters.find((f) => f.column === 'SubAccountId')).toBeUndefined();
  });
});
