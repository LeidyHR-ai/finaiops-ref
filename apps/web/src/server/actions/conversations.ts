'use server';

import { and, eq } from 'drizzle-orm';
import { auth } from '@/lib/auth/config';
import { getDb } from '@/lib/postgres/client';
import { conversations } from '@/lib/postgres/schema';

export async function loadOrCreateConversation(maybeId?: string): Promise<string> {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) throw new Error('Unauthorized');
  const db = await getDb();

  if (typeof maybeId === 'string' && maybeId.length > 0) {
    const rows = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, maybeId), eq(conversations.ownerId, userId)));
    const existing = rows[0];
    if (existing) return existing.id;
  }

  const [created] = await db
    .insert(conversations)
    .values({ ownerId: userId, title: 'Nueva conversacion' })
    .returning({ id: conversations.id });
  if (!created) throw new Error('Failed to create conversation');
  return created.id;
}
