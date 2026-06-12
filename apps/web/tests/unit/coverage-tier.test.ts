import { describe, it, expect } from 'vitest';
import { getCoverageTier } from '../../src/lib/tag-quality/coverage-tier';

describe('getCoverageTier', () => {
  it('returns inicial for pct < 50', () => {
    expect(getCoverageTier(0).label).toBe('Cobertura inicial');
    expect(getCoverageTier(49).label).toBe('Cobertura inicial');
  });

  it('returns limitada for 50 <= pct < 65', () => {
    expect(getCoverageTier(50).label).toBe('Cobertura limitada');
    expect(getCoverageTier(64).label).toBe('Cobertura limitada');
  });

  it('returns intermedia for 65 <= pct < 85', () => {
    expect(getCoverageTier(65).label).toBe('Cobertura intermedia');
    expect(getCoverageTier(84).label).toBe('Cobertura intermedia');
  });

  it('returns consistente for 85 <= pct < 98', () => {
    expect(getCoverageTier(85).label).toBe('Cobertura consistente');
    expect(getCoverageTier(97).label).toBe('Cobertura consistente');
  });

  it('returns integral for pct >= 98', () => {
    expect(getCoverageTier(98).label).toBe('Cobertura integral');
    expect(getCoverageTier(100).label).toBe('Cobertura integral');
  });

  it('each tier returns a className with tailwind colors', () => {
    expect(getCoverageTier(10).className).toContain('text-destructive');
    expect(getCoverageTier(55).className).toContain('text-red');
    expect(getCoverageTier(70).className).toContain('text-amber');
    expect(getCoverageTier(90).className).toContain('text-emerald');
    expect(getCoverageTier(99).className).toMatch(/font-semibold/);
  });
});
