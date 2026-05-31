import { describe, it, expect } from 'vitest';
import { tagContracts } from '@/lib/postgres/schema/tag-quality';

describe('tagContracts schema', () => {
  it('exposes id, tenantId, version, signedAt, signedBy, status', () => {
    const cols = Object.keys(tagContracts);
    expect(cols).toEqual(
      expect.arrayContaining(['id', 'tenantId', 'version', 'signedAt', 'signedBy', 'status']),
    );
  });
});
