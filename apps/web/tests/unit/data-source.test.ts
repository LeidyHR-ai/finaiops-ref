import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { isFakeMode } from '../../src/lib/data/source';

describe('isFakeMode (production guard)', () => {
  // vi.stubEnv allows assigning to process.env.* even when @types/node marks
  // them as readonly. vi.unstubAllEnvs() restores between cases.
  beforeEach(() => {
    vi.unstubAllEnvs();
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('returns false when flag is unset', () => {
    expect(isFakeMode()).toBe(false);
  });

  it('returns false when flag is any value other than the exact string "true"', () => {
    vi.stubEnv('USE_FAKE_DATA', 'TRUE');
    expect(isFakeMode()).toBe(false);
    vi.stubEnv('USE_FAKE_DATA', '1');
    expect(isFakeMode()).toBe(false);
    vi.stubEnv('USE_FAKE_DATA', 'yes');
    expect(isFakeMode()).toBe(false);
  });

  it('returns true in dev when flag is exactly "true"', () => {
    vi.stubEnv('USE_FAKE_DATA', 'true');
    vi.stubEnv('NODE_ENV', 'development');
    expect(isFakeMode()).toBe(true);
  });

  it('returns true in test env when flag is exactly "true"', () => {
    vi.stubEnv('USE_FAKE_DATA', 'true');
    vi.stubEnv('NODE_ENV', 'test');
    expect(isFakeMode()).toBe(true);
  });

  // Defense-in-depth: graphify audit 2026-05-21 flagged that fake-data is
  // dangerously close to production code paths. The guard ensures an
  // accidental USE_FAKE_DATA=true in a prod deploy fails loudly instead of
  // silently serving fixtures to customers.
  it('throws when NODE_ENV=production AND USE_FAKE_DATA=true', () => {
    vi.stubEnv('USE_FAKE_DATA', 'true');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => isFakeMode()).toThrow(/USE_FAKE_DATA=true is forbidden when NODE_ENV=production/);
  });

  it('does NOT throw in production when flag is false or unset', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(isFakeMode()).toBe(false);
    vi.stubEnv('USE_FAKE_DATA', 'false');
    expect(isFakeMode()).toBe(false);
  });
});
