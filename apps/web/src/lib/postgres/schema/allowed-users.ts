import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const allowedUsers = pgTable('allowed_users', {
  email: text('email').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  status: text('status', { enum: ['approved', 'revoked'] })
    .notNull()
    .default('approved'),
  invitedBy: text('invited_by'),
  invitedAt: timestamp('invited_at', { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  notes: text('notes'),
});
