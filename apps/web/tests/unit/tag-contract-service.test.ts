import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ContractDraft } from '@/lib/tag-quality/contract-types';

// Closure-driven fake drizzle: supports the chains used by the service.
//   select().from().where().orderBy().limit() -> resolves array
//   update().set().where() -> awaitable
//   insert().values().returning() -> resolves array
//   transaction(fn) -> calls fn with the mock as tx
const mockTx = {
  select: vi.fn().mockReturnThis(),
  from: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  orderBy: vi.fn().mockReturnThis(),
  limit: vi.fn().mockResolvedValue([]),
  update: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  returning: vi.fn(),
};

vi.mock('@/lib/postgres/client', () => ({
  getDb: vi.fn(async () => ({
    transaction: vi.fn(async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx)),
  })),
}));

import { createContract } from '@/server/services/tag-contract';

describe('createContract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Re-thread chainable returns after clear.
    mockTx.select.mockReturnThis();
    mockTx.from.mockReturnThis();
    mockTx.where.mockReturnThis();
    mockTx.orderBy.mockReturnThis();
    mockTx.update.mockReturnThis();
    mockTx.set.mockReturnThis();
    mockTx.insert.mockReturnThis();
    mockTx.values.mockReturnThis();
    mockTx.limit.mockResolvedValue([]); // no prior version by default
  });

  it('creates version 1 when no prior contract exists', async () => {
    const now = new Date('2026-05-30T22:00:00Z');
    mockTx.returning.mockResolvedValueOnce([
      {
        id: 'contract-uuid-1',
        tenantId: 'TI724',
        version: 1,
        signedAt: now,
        signedBy: 'user-1',
        status: 'active',
        notes: null,
      },
    ]);
    // keyRow returning for the single key insert
    mockTx.returning.mockResolvedValueOnce([{ id: 'key-row-1' }]);

    const draft: ContractDraft = {
      tenantId: 'TI724',
      keys: [
        {
          name: 'Application_Service',
          isRequired: true,
          values: [{ name: null, isOpenSet: true }],
        },
      ],
    };

    const result = await createContract(draft, 'user-1');
    expect(result.version).toBe(1);
    expect(result.tenantId).toBe('TI724');
    expect(result.keys).toHaveLength(1);
    expect(result.status).toBe('active');
    // No supersede on a virgin tenant.
    expect(mockTx.update).not.toHaveBeenCalled();
  });

  it('supersedes previous active contract and creates version N+1', async () => {
    mockTx.limit.mockResolvedValueOnce([{ version: 3 }]); // prior version exists
    mockTx.returning
      .mockResolvedValueOnce([
        {
          id: 'contract-uuid-2',
          tenantId: 'TI724',
          version: 4,
          signedAt: new Date(),
          signedBy: 'user-2',
          status: 'active',
          notes: null,
        },
      ])
      .mockResolvedValueOnce([{ id: 'key-row-2' }]);

    const draft: ContractDraft = {
      tenantId: 'TI724',
      keys: [{ name: 'Owner', isRequired: false, values: [{ name: null, isOpenSet: true }] }],
    };

    const result = await createContract(draft, 'user-2');
    expect(result.version).toBe(4);
    expect(mockTx.update).toHaveBeenCalled(); // supersede was called
  });

  it('persists sub overrides when provided', async () => {
    mockTx.returning
      .mockResolvedValueOnce([
        {
          id: 'contract-uuid-3',
          tenantId: 'TI724',
          version: 1,
          signedAt: new Date(),
          signedBy: 'user-3',
          status: 'active',
          notes: null,
        },
      ])
      .mockResolvedValueOnce([{ id: 'key-row-3' }]);

    const draft: ContractDraft = {
      tenantId: 'TI724',
      keys: [
        {
          name: 'Application_Service',
          isRequired: true,
          values: [{ name: null, isOpenSet: true }],
        },
      ],
      subOverrides: [
        {
          subAccountId: 'sub-1',
          keyName: 'Application_Service',
          aflojaRequerida: true,
          notes: 'temporal',
        },
      ],
    };

    const result = await createContract(draft, 'user-3');
    expect(result.subOverrides).toHaveLength(1);
    // Verify that an insert was issued for the override table specifically by
    // counting total .insert() calls: 1 contract + 1 key + 1 value + 1 override = 4.
    expect(mockTx.insert).toHaveBeenCalledTimes(4);
  });
});
