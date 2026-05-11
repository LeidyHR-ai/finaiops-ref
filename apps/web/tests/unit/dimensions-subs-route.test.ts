import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/auth/config', () => ({
  auth: vi.fn(),
}));

import { auth } from '@/lib/auth/config';
import { GET } from '@/app/api/dimensions/subs/route';

describe('GET /api/dimensions/subs', () => {
  beforeEach(() => vi.resetAllMocks());

  it('returns 401 when not authenticated', async () => {
    vi.mocked(auth).mockResolvedValueOnce(null as never);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('returns 401 when session has no user', async () => {
    vi.mocked(auth).mockResolvedValueOnce({} as never);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('returns the known sub-account list for authenticated users', async () => {
    vi.mocked(auth).mockResolvedValueOnce({
      user: { email: 'x@ti724.com' },
    } as never);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as Array<{
      sub_account_id: string;
      sub_account_name: string;
    }>;
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBe(7);
    for (const row of body) {
      expect(row).toHaveProperty('sub_account_id');
      expect(row).toHaveProperty('sub_account_name');
      expect(row.sub_account_id.startsWith('/subscriptions/')).toBe(true);
    }
    const names = body.map((s) => s.sub_account_name);
    expect(names).toEqual(
      expect.arrayContaining([
        'FinOps',
        '12K',
        'CLIENTES-PRODUCCION',
        'TI724-PRODUCCION',
        'TI724-PRUEBAS',
        'TI724-AI-PRODUCCION',
        'TI724-AI-PRUEBAS',
      ]),
    );
  });
});
