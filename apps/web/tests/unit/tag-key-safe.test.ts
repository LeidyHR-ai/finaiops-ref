import { describe, it, expect } from 'vitest';
import { TAG_KEY_SAFE_RE, assertTagKeySafe, sanitize } from '@/lib/tag-quality/tag-key-safe';

describe('TAG_KEY_SAFE_RE', () => {
  it.each([['Owner'], ['owner_team'], ['cost-center'], ['Application_Service'], ['a1B2_c-3']])(
    'accepts %s',
    (key) => {
      expect(TAG_KEY_SAFE_RE.test(key)).toBe(true);
    },
  );

  it.each([
    [''],
    ['owner.team'],
    ['owner team'],
    ['owner:team'],
    ['owner/team'],
    ["o'wner"],
    ['owner;DROP TABLE'],
  ])('rejects %s', (key) => {
    expect(TAG_KEY_SAFE_RE.test(key)).toBe(false);
  });
});

describe('assertTagKeySafe', () => {
  it('returns void for safe keys', () => {
    expect(() => assertTagKeySafe('Owner')).not.toThrow();
  });

  it('throws Error with the key embedded for unsafe keys', () => {
    expect(() => assertTagKeySafe('owner.team')).toThrow(/owner\.team/);
  });
});

describe('sanitize', () => {
  it('replaces unsafe chars (incl. hyphen) with underscore for SQL aliases', () => {
    expect(sanitize('Owner')).toBe('Owner');
    expect(sanitize('cost-center')).toBe('cost_center');
    expect(sanitize('owner team')).toBe('owner_team');
    expect(sanitize('owner.team')).toBe('owner_team');
    expect(sanitize('Application_Service')).toBe('Application_Service');
  });
});
