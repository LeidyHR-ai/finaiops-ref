import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Session } from 'next-auth';

// Mock the heavy collaborators so the route is testable as a pure
// request→response transform. C4+C5 (adversarial review 2026-06-05).

const authMock = vi.fn<() => Promise<Session | null>>();
const signContractMock = vi.fn();

vi.mock('@/lib/auth/config', () => ({
  auth: () => authMock(),
}));

vi.mock('@/server/services/tag-contract', () => ({
  signContract: (...args: unknown[]) => signContractMock(...args),
}));

import { POST } from '@/app/api/tag-contract/sign/route';

function buildSession(tenantId: string | undefined): Session {
  return {
    user: {
      id: 'user-1',
      email: 'admin@ti724.com',
      tenantId: tenantId as unknown as string,
    },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as unknown as Session;
}

function buildRequest(body: unknown): Request {
  return new Request('http://localhost/api/tag-contract/sign', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const validBody = {
  keys: [{ name: 'Environment', isRequired: true, values: [{ name: 'prod', isOpenSet: false }] }],
};

describe('POST /api/tag-contract/sign — C4+C5 tenant hardening', () => {
  beforeEach(() => {
    authMock.mockReset();
    signContractMock.mockReset();
    signContractMock.mockResolvedValue({ contract: { id: 1 }, mdPath: 'mock' });
  });

  it('returns 401 when no session', async () => {
    authMock.mockResolvedValue(null);
    const res = await POST(buildRequest(validBody));
    expect(res.status).toBe(401);
    expect(signContractMock).not.toHaveBeenCalled();
  });

  it('signs when body omits tenantId, using the session value', async () => {
    authMock.mockResolvedValue(buildSession('TI724'));
    const res = await POST(buildRequest(validBody));
    expect(res.status).toBe(200);
    expect(signContractMock).toHaveBeenCalledTimes(1);
    expect(signContractMock.mock.calls[0]![0]).toMatchObject({ tenantId: 'TI724' });
  });

  it('signs when body.tenantId matches session', async () => {
    authMock.mockResolvedValue(buildSession('TI724'));
    const res = await POST(buildRequest({ ...validBody, tenantId: 'TI724' }));
    expect(res.status).toBe(200);
    expect(signContractMock).toHaveBeenCalledTimes(1);
    expect(signContractMock.mock.calls[0]![0]).toMatchObject({ tenantId: 'TI724' });
  });

  it('returns 403 when body.tenantId is a valid shape but differs from session', async () => {
    authMock.mockResolvedValue(buildSession('TI724'));
    const res = await POST(buildRequest({ ...validBody, tenantId: 'OTHER_TENANT' }));
    expect(res.status).toBe(403);
    expect(signContractMock).not.toHaveBeenCalled();
  });

  it('returns 400 when body.tenantId fails shape regex (traversal-like)', async () => {
    authMock.mockResolvedValue(buildSession('TI724'));
    const res = await POST(buildRequest({ ...validBody, tenantId: '../../traversal' }));
    expect(res.status).toBe(400);
    expect(signContractMock).not.toHaveBeenCalled();
  });

  it('returns 400 when body.tenantId is too long (>32 chars)', async () => {
    authMock.mockResolvedValue(buildSession('TI724'));
    const res = await POST(buildRequest({ ...validBody, tenantId: 'A'.repeat(64) }));
    expect(res.status).toBe(400);
    expect(signContractMock).not.toHaveBeenCalled();
  });

  it('returns 400 when keys missing (existing contract validation untouched)', async () => {
    authMock.mockResolvedValue(buildSession('TI724'));
    const res = await POST(buildRequest({}));
    expect(res.status).toBe(400);
  });
});
