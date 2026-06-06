import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Session } from 'next-auth';

// HIGH server actions bypass (Codex 2026-06-05): admin con allowlist revocada
// pero sesión NextAuth viva conservaba acceso a mutations hasta ~7 días.
// requireAdminAllowed centraliza ambos checks; estos tests prueban el gate.

const authMock = vi.fn<() => Promise<Session | null>>();
const isEmailAllowedMock = vi.fn<(email: string) => Promise<boolean>>();

vi.mock('@/lib/auth/config', () => ({
  auth: () => authMock(),
}));

vi.mock('@/lib/auth/allowlist', () => ({
  isEmailAllowed: (email: string) => isEmailAllowedMock(email),
}));

function buildSession(email: string, tenantId = 'TI724'): Session {
  return {
    user: { id: 'user-1', email, tenantId } as unknown,
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as unknown as Session;
}

let originalAdmin: string | undefined;

beforeEach(() => {
  originalAdmin = process.env.AUTH_ADMIN_EMAILS;
  process.env.AUTH_ADMIN_EMAILS = 'admin@ti724.com,owner@ti724.com';
  authMock.mockReset();
  isEmailAllowedMock.mockReset();
});

afterEach(() => {
  if (originalAdmin === undefined) delete process.env.AUTH_ADMIN_EMAILS;
  else process.env.AUTH_ADMIN_EMAILS = originalAdmin;
});

async function loadFn() {
  vi.resetModules();
  const mod = await import('@/lib/auth/require-admin');
  return mod.requireAdminAllowed;
}

describe('requireAdminAllowed', () => {
  it('returns email+tenantId when admin AND in allowlist', async () => {
    authMock.mockResolvedValue(buildSession('admin@ti724.com'));
    isEmailAllowedMock.mockResolvedValue(true);
    const fn = await loadFn();
    const result = await fn();
    expect(result.email).toBe('admin@ti724.com');
    expect(result.tenantId).toBe('TI724');
  });

  it('throws Forbidden when admin BUT allowlist revoked', async () => {
    authMock.mockResolvedValue(buildSession('admin@ti724.com'));
    isEmailAllowedMock.mockResolvedValue(false);
    const fn = await loadFn();
    await expect(fn()).rejects.toThrow('Forbidden');
  });

  it('throws Forbidden when email is in allowlist BUT not admin', async () => {
    authMock.mockResolvedValue(buildSession('random@ti724.com'));
    isEmailAllowedMock.mockResolvedValue(true);
    const fn = await loadFn();
    await expect(fn()).rejects.toThrow('Forbidden');
    // Allowlist check no debería ni dispararse cuando isAdminEmail ya falló.
    expect(isEmailAllowedMock).not.toHaveBeenCalled();
  });

  it('throws Forbidden when there is no session at all', async () => {
    authMock.mockResolvedValue(null);
    const fn = await loadFn();
    await expect(fn()).rejects.toThrow('Forbidden');
  });
});
