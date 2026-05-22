import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { isFakeMode } from '../../src/lib/data/source';

describe('isFakeMode (production guard)', () => {
  const originalFlag = process.env.USE_FAKE_DATA;
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    delete process.env.USE_FAKE_DATA;
    delete process.env.NODE_ENV;
  });

  afterEach(() => {
    process.env.USE_FAKE_DATA = originalFlag;
    process.env.NODE_ENV = originalEnv;
  });

  it('returns false when flag is unset', () => {
    expect(isFakeMode()).toBe(false);
  });

  it('returns false when flag is any value other than the exact string "true"', () => {
    process.env.USE_FAKE_DATA = 'TRUE';
    expect(isFakeMode()).toBe(false);
    process.env.USE_FAKE_DATA = '1';
    expect(isFakeMode()).toBe(false);
    process.env.USE_FAKE_DATA = 'yes';
    expect(isFakeMode()).toBe(false);
  });

  it('returns true in dev when flag is exactly "true"', () => {
    process.env.USE_FAKE_DATA = 'true';
    process.env.NODE_ENV = 'development';
    expect(isFakeMode()).toBe(true);
  });

  it('returns true in test env when flag is exactly "true"', () => {
    process.env.USE_FAKE_DATA = 'true';
    process.env.NODE_ENV = 'test';
    expect(isFakeMode()).toBe(true);
  });

  // Defense-in-depth: graphify audit 2026-05-21 flagged that fake-data is
  // dangerously close to production code paths. The guard ensures an
  // accidental USE_FAKE_DATA=true in a prod deploy fails loudly instead of
  // silently serving fixtures to customers.
  it('throws when NODE_ENV=production AND USE_FAKE_DATA=true', () => {
    process.env.USE_FAKE_DATA = 'true';
    process.env.NODE_ENV = 'production';
    expect(() => isFakeMode()).toThrow(/USE_FAKE_DATA=true is forbidden when NODE_ENV=production/);
  });

  it('does NOT throw in production when flag is false or unset', () => {
    process.env.NODE_ENV = 'production';
    expect(isFakeMode()).toBe(false);
    process.env.USE_FAKE_DATA = 'false';
    expect(isFakeMode()).toBe(false);
  });
});
