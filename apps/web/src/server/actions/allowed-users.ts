'use server';

import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/postgres/client';
import { allowedUsers } from '@/lib/postgres/schema';
import { requireAdminAllowed } from '@/lib/auth/require-admin';

export interface AllowedUserRow {
  email: string;
  status: 'approved' | 'revoked';
  invitedBy: string | null;
  invitedAt: Date;
  revokedAt: Date | null;
  notes: string | null;
}

export async function listAllowedUsers(): Promise<AllowedUserRow[]> {
  await requireAdminAllowed();
  const db = await getDb();
  return (await db.select().from(allowedUsers).orderBy(allowedUsers.invitedAt)) as AllowedUserRow[];
}

export async function inviteAllowedUser(formData: FormData): Promise<void> {
  const { email: adminEmail, tenantId } = await requireAdminAllowed();
  const rawEmail = String(formData.get('email') ?? '');
  const notes = String(formData.get('notes') ?? '').trim() || null;
  const email = rawEmail.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Email inválido');
  }
  const db = await getDb();
  await db
    .insert(allowedUsers)
    .values({
      email,
      tenantId,
      status: 'approved',
      invitedBy: adminEmail,
      notes,
    })
    .onConflictDoUpdate({
      target: allowedUsers.email,
      set: {
        status: 'approved',
        revokedAt: null,
        invitedBy: adminEmail,
        notes,
      },
    });
  revalidatePath('/admin/users');
}

export async function revokeAllowedUser(formData: FormData): Promise<void> {
  await requireAdminAllowed();
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();
  if (!email) throw new Error('Email requerido');
  const db = await getDb();
  await db
    .update(allowedUsers)
    .set({ status: 'revoked', revokedAt: new Date() })
    .where(eq(allowedUsers.email, email));
  revalidatePath('/admin/users');
}

export async function reactivateAllowedUser(formData: FormData): Promise<void> {
  const { email: adminEmail } = await requireAdminAllowed();
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();
  if (!email) throw new Error('Email requerido');
  const db = await getDb();
  await db
    .update(allowedUsers)
    .set({ status: 'approved', revokedAt: null, invitedBy: adminEmail })
    .where(eq(allowedUsers.email, email));
  revalidatePath('/admin/users');
}
