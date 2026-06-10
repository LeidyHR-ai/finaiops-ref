import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Session } from 'next-auth';

// Conversation persistence (2026-06-09): loadOrCreateConversation valida la
// posesión del id antes de reutilizarlo, y crea uno nuevo si falta o pertenece
// a otro usuario. Estos tests fijan el contrato.

const authMock = vi.fn<() => Promise<Session | null>>();
const selectWhereMock = vi.fn<() => Promise<Array<{ id: string }>>>();
const insertReturningMock = vi.fn<() => Promise<Array<{ id: string }>>>();

vi.mock('@/lib/auth/config', () => ({
  auth: () => authMock(),
}));

const dbMock = {
  select: () => ({
    from: () => ({
      where: () => selectWhereMock(),
    }),
  }),
  insert: () => ({
    values: () => ({
      returning: () => insertReturningMock(),
    }),
  }),
};

vi.mock('@/lib/postgres/client', () => ({
  getDb: () => Promise.resolve(dbMock),
}));

vi.mock('@/lib/postgres/schema', () => ({
  conversations: 'conversations-sentinel',
}));

function buildSession(userId = 'user-1'): Session {
  return {
    user: { id: userId } as unknown,
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as unknown as Session;
}

beforeEach(() => {
  authMock.mockReset();
  selectWhereMock.mockReset();
  insertReturningMock.mockReset();
});

async function loadFn() {
  vi.resetModules();
  const mod = await import('@/server/actions/conversations');
  return mod.loadOrCreateConversation;
}

describe('loadOrCreateConversation', () => {
  it('returns existing id when maybeId belongs to the current user', async () => {
    authMock.mockResolvedValue(buildSession());
    selectWhereMock.mockResolvedValue([{ id: 'conv-1' }]);

    const fn = await loadFn();
    const id = await fn('conv-1');

    expect(id).toBe('conv-1');
    expect(selectWhereMock).toHaveBeenCalledTimes(1);
    expect(insertReturningMock).not.toHaveBeenCalled();
  });

  it('creates new conversation when maybeId is undefined', async () => {
    authMock.mockResolvedValue(buildSession());
    insertReturningMock.mockResolvedValue([{ id: 'conv-new' }]);

    const fn = await loadFn();
    const id = await fn();

    expect(id).toBe('conv-new');
    expect(selectWhereMock).not.toHaveBeenCalled();
    expect(insertReturningMock).toHaveBeenCalledTimes(1);
  });

  it('falls through to create when maybeId belongs to another user', async () => {
    authMock.mockResolvedValue(buildSession());
    selectWhereMock.mockResolvedValue([]);
    insertReturningMock.mockResolvedValue([{ id: 'conv-new' }]);

    const fn = await loadFn();
    const id = await fn('conv-someone-else');

    expect(id).toBe('conv-new');
    expect(selectWhereMock).toHaveBeenCalledTimes(1);
    expect(insertReturningMock).toHaveBeenCalledTimes(1);
  });

  it('throws Unauthorized when no session', async () => {
    authMock.mockResolvedValue(null);

    const fn = await loadFn();
    await expect(fn('conv-1')).rejects.toThrow(/Unauthorized/);
  });
});
