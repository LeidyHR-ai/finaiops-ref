'use server';

import { auth } from '@/lib/auth/config';
import { getDb } from '@/lib/postgres/client';
import { conversations } from '@/lib/postgres/schema';

export async function ensureActiveConversation(): Promise<string> {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) throw new Error('Unauthorized');
  const db = await getDb();
  const [created] = await db
    .insert(conversations)
    .values({ ownerId: userId, title: 'Nueva conversación' })
    .returning({ id: conversations.id });
  if (!created) throw new Error('Failed to create conversation');
  return created.id;
}
