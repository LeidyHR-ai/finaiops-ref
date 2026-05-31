import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { resolveTenantId, DEFAULT_TENANT_ID } from '@/lib/config/tenant';

describe('resolveTenantId', () => {
  const originalEnv = process.env.TENANT_ID;
  beforeEach(() => {
    delete process.env.TENANT_ID;
  });

  it('returns default TI724 when no env var', () => {
    expect(resolveTenantId()).toBe('TI724');
    expect(DEFAULT_TENANT_ID).toBe('TI724');
  });

  it('returns env override when set', () => {
    process.env.TENANT_ID = 'acme';
    expect(resolveTenantId()).toBe('acme');
  });

  afterAll(() => {
    if (originalEnv === undefined) delete process.env.TENANT_ID;
    else process.env.TENANT_ID = originalEnv;
  });
});
