import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/postgres/client';
import { allowedUsers } from '@/lib/postgres/schema';
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant';

const envAllowed = (process.env.AUTH_ALLOWED_EMAILS ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

let bootstrapped = false;

async function bootstrapIfEmpty(): Promise<void> {
  if (bootstrapped) return;
  if (envAllowed.length === 0) {
    bootstrapped = true;
    return;
  }
  try {
    const db = await getDb();
    const existing = await db.select({ email: allowedUsers.email }).from(allowedUsers).limit(1);
    if (existing.length === 0) {
      await db
        .insert(allowedUsers)
        .values(
          envAllowed.map((email) => ({
            email,
            tenantId: DEFAULT_TENANT_ID,
            status: 'approved' as const,
            invitedBy: 'bootstrap:AUTH_ALLOWED_EMAILS',
            notes: 'Seeded from env var on first run',
          })),
        )
        .onConflictDoNothing();
    }
    bootstrapped = true;
  } catch {
    // DB may not be ready; do not block sign-in evaluation.
  }
}

export async function isEmailAllowed(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  await bootstrapIfEmpty();
  try {
    const db = await getDb();
    const [row] = await db
      .select({ status: allowedUsers.status })
      .from(allowedUsers)
      .where(eq(allowedUsers.email, normalized));
    if (row) return row.status === 'approved';
  } catch {
    // Fall through to env fallback if DB unavailable.
  }
  return envAllowed.includes(normalized);
}
