import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ContractDraft } from '@/lib/tag-quality/contract-types';

// Fake drizzle query builders. Two distinct chainable thenable builders share
// one shell:
//   - readBuilder: select().from().where()/.orderBy()/.limit() — thenable,
//     pulls from `readQueue` (one fixture per query).
//   - writeBuilder: insert().values()/.returning() and update().set().where()
//     — thenable, resolves to `[]`. `.returning()` pulls from `returningQueue`.
//
// Why two builders? Both insert chains AND select chains are awaited, but
// they need different responses (read fixture vs write ack). A single
// thenable would conflate them.
//
// transaction(fn) gives fn the same shell as tx — call-counts for `insert`,
// `update`, `select` on the shell are inspectable in tests.

const readQueue: unknown[][] = [];
const returningQueue: unknown[][] = [];

const readBuilder: Record<string, unknown> = {};
['from', 'where', 'orderBy', 'limit'].forEach((m) => {
  readBuilder[m] = vi.fn(() => readBuilder);
});
(readBuilder as { then: (r: (v: unknown) => void) => void }).then = (
  resolve: (v: unknown) => void,
) => {
  resolve(readQueue.shift() ?? []);
};

const writeBuilder: Record<string, unknown> = {};
['values', 'set', 'where'].forEach((m) => {
  writeBuilder[m] = vi.fn(() => writeBuilder);
});
(writeBuilder as { then: (r: (v: unknown) => void) => void }).then = (
  resolve: (v: unknown) => void,
) => {
  resolve([]);
};
writeBuilder.returning = vi.fn(() => Promise.resolve(returningQueue.shift() ?? []));

// Shell = what getDb() returns. NOT thenable (so `await getDb()` resolves
// straight to the shell). Each top-level method returns the matching builder.
const selectFn = vi.fn(() => readBuilder);
const insertFn = vi.fn(() => writeBuilder);
const updateFn = vi.fn(() => writeBuilder);
const transactionFn = vi.fn();

function makeDb() {
  return {
    select: selectFn,
    insert: insertFn,
    update: updateFn,
    transaction: transactionFn,
  };
}

vi.mock('@/lib/postgres/client', () => ({
  getDb: vi.fn(() => makeDb()),
}));

import { createContract, getActiveContract } from '@/server/services/tag-contract';
import { getDb } from '@/lib/postgres/client';

function resetMocks() {
  readQueue.length = 0;
  returningQueue.length = 0;
  // Re-thread spies AFTER vi.clearAllMocks() wipes implementations.
  ['from', 'where', 'orderBy', 'limit'].forEach((m) =>
    (readBuilder[m] as ReturnType<typeof vi.fn>).mockImplementation(() => readBuilder),
  );
  ['values', 'set', 'where'].forEach((m) =>
    (writeBuilder[m] as ReturnType<typeof vi.fn>).mockImplementation(() => writeBuilder),
  );
  (writeBuilder.returning as ReturnType<typeof vi.fn>).mockImplementation(() =>
    Promise.resolve(returningQueue.shift() ?? []),
  );
  selectFn.mockImplementation(() => readBuilder);
  insertFn.mockImplementation(() => writeBuilder);
  updateFn.mockImplementation(() => writeBuilder);
  // Pass-through transaction: fn receives the same shell-shaped tx.
  transactionFn.mockImplementation(
    async (fn: (tx: ReturnType<typeof makeDb>) => Promise<unknown>) => fn(makeDb()),
  );
  (getDb as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => makeDb());
}

describe('createContract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMocks();
  });

  it('creates version 1 when no prior contract exists', async () => {
    // 1. latest version query (select).from().where().orderBy().limit() -> []
    readQueue.push([]);
    // 2. contract insert .returning() -> contractRow
    returningQueue.push([
      {
        id: 'contract-uuid-1',
        tenantId: 'TI724',
        version: 1,
        signedAt: new Date('2026-05-30T22:00:00Z'),
        signedBy: 'user-1',
        status: 'active',
        notes: null,
      },
    ]);
    // 3. key insert .returning() -> keyRow
    returningQueue.push([{ id: 'key-row-1' }]);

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
    expect(updateFn).not.toHaveBeenCalled();
  });

  it('supersedes previous active contract and creates version N+1', async () => {
    readQueue.push([{ version: 3 }]); // latest version
    returningQueue.push([
      {
        id: 'contract-uuid-2',
        tenantId: 'TI724',
        version: 4,
        signedAt: new Date(),
        signedBy: 'user-2',
        status: 'active',
        notes: null,
      },
    ]);
    returningQueue.push([{ id: 'key-row-2' }]);

    const draft: ContractDraft = {
      tenantId: 'TI724',
      keys: [{ name: 'Owner', isRequired: false, values: [{ name: null, isOpenSet: true }] }],
    };

    const result = await createContract(draft, 'user-2');
    expect(result.version).toBe(4);
    expect(updateFn).toHaveBeenCalled(); // supersede happened
  });

  it('persists sub overrides when provided', async () => {
    readQueue.push([]);
    returningQueue.push([
      {
        id: 'contract-uuid-3',
        tenantId: 'TI724',
        version: 1,
        signedAt: new Date(),
        signedBy: 'user-3',
        status: 'active',
        notes: null,
      },
    ]);
    returningQueue.push([{ id: 'key-row-3' }]);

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
    // 1 contract + 1 key + 1 value + 1 override = 4 inserts total.
    expect(insertFn).toHaveBeenCalledTimes(4);
  });
});

describe('getActiveContract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMocks();
  });

  it('returns null when no active contract exists', async () => {
    readQueue.push([]); // contract lookup -> empty
    const result = await getActiveContract('no-such-tenant');
    expect(result).toBeNull();
  });

  it('returns hydrated contract with keys, values, and overrides', async () => {
    // 1. contract row
    readQueue.push([
      {
        id: 'c-1',
        tenantId: 'TI724',
        version: 7,
        signedAt: new Date('2026-05-01T00:00:00Z'),
        signedBy: 'user-99',
        status: 'active',
        notes: 'first signed',
      },
    ]);
    // 2. keyRows
    readQueue.push([
      { id: 'k-1', contractId: 'c-1', keyName: 'Application_Service', isRequired: true },
      { id: 'k-2', contractId: 'c-1', keyName: 'Owner', isRequired: false },
    ]);
    // 3. valueRows for k-1 (Promise.all preserves keyRows order, so k-1 first)
    readQueue.push([
      { id: 'v-1', contractKeyId: 'k-1', valueName: 'web', isOpenSet: false },
      { id: 'v-2', contractKeyId: 'k-1', valueName: 'api', isOpenSet: false },
    ]);
    // 4. valueRows for k-2
    readQueue.push([{ id: 'v-3', contractKeyId: 'k-2', valueName: null, isOpenSet: true }]);
    // 5. overrideRows
    readQueue.push([
      {
        id: 'o-1',
        contractId: 'c-1',
        subAccountId: 'sub-A',
        keyName: 'Application_Service',
        aflojaRequerida: true,
        notes: null,
      },
    ]);

    const result = await getActiveContract('TI724');
    expect(result).not.toBeNull();
    expect(result?.id).toBe('c-1');
    expect(result?.tenantId).toBe('TI724');
    expect(result?.version).toBe(7);
    expect(result?.keys).toHaveLength(2);
    expect(result?.keys[0]?.name).toBe('Application_Service');
    expect(result?.keys[0]?.values).toHaveLength(2);
    expect(result?.keys[1]?.values[0]?.isOpenSet).toBe(true);
    expect(result?.subOverrides).toHaveLength(1);
    expect(result?.subOverrides[0]?.subAccountId).toBe('sub-A');
  });
});
