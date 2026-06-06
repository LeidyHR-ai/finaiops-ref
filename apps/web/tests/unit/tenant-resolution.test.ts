import { describe, it, expect } from 'vitest';
import type { Session } from 'next-auth';
import {
  getSessionTenantId,
  isValidTenantId,
  MissingTenantError,
  DEFAULT_TENANT_ID,
} from '@/lib/config/tenant';

function buildSession(tenantId: string | undefined | null): Session {
  return {
    user: {
      id: 'user-id',
      email: 'a@b.test',
      tenantId: tenantId as unknown as string,
    },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as unknown as Session;
}

describe('getSessionTenantId', () => {
  it('exports DEFAULT_TENANT_ID for bootstrap/seeders only', () => {
    expect(DEFAULT_TENANT_ID).toBe('TI724');
  });

  it('returns the tenantId from session.user', () => {
    expect(getSessionTenantId(buildSession('TI724'))).toBe('TI724');
  });

  it('isolates two sessions with distinct tenantIds', () => {
    const a = buildSession('TENANT_A');
    const b = buildSession('TENANT_B');
    expect(getSessionTenantId(a)).toBe('TENANT_A');
    expect(getSessionTenantId(b)).toBe('TENANT_B');
    expect(getSessionTenantId(a)).not.toBe(getSessionTenantId(b));
  });

  it('throws MissingTenantError when session is null', () => {
    expect(() => getSessionTenantId(null)).toThrow(MissingTenantError);
  });

  it('throws MissingTenantError when session.user is missing', () => {
    expect(() => getSessionTenantId({ expires: 'x' } as unknown as Session)).toThrow(
      MissingTenantError,
    );
  });

  it('throws MissingTenantError when tenantId is missing', () => {
    expect(() => getSessionTenantId(buildSession(undefined))).toThrow(MissingTenantError);
  });

  it('throws MissingTenantError when tenantId fails shape regex', () => {
    expect(() => getSessionTenantId(buildSession('../../traversal'))).toThrow(MissingTenantError);
    expect(() => getSessionTenantId(buildSession('tenant with space'))).toThrow(MissingTenantError);
    expect(() => getSessionTenantId(buildSession('a'.repeat(64)))).toThrow(MissingTenantError);
  });

  it('isValidTenantId accepts shape and rejects junk', () => {
    expect(isValidTenantId('TI724')).toBe(true);
    expect(isValidTenantId('TENANT-1')).toBe(true);
    expect(isValidTenantId('TENANT_A')).toBe(true);
    expect(isValidTenantId('lowercase')).toBe(false);
    expect(isValidTenantId('with space')).toBe(false);
    expect(isValidTenantId('../../')).toBe(false);
    expect(isValidTenantId('')).toBe(false);
    expect(isValidTenantId(null)).toBe(false);
    expect(isValidTenantId(123)).toBe(false);
  });
});
