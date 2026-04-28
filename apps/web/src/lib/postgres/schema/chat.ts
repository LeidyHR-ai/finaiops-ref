import { pgTable, text, jsonb, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { dashboards } from './dashboards';

export const conversations = pgTable('conversations', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  activeDashboardId: uuid('active_dashboard_id').references(() => dashboards.id, {
    onDelete: 'set null',
  }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable('messages', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  conversationId: uuid('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['user', 'assistant', 'tool'] }).notNull(),
  content: jsonb('content').notNull(),
  tokenUsage: jsonb('token_usage'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const generatedCharts = pgTable('generated_charts', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  conversationId: uuid('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  messageId: uuid('message_id')
    .notNull()
    .references(() => messages.id, { onDelete: 'cascade' }),
  chartType: text('chart_type').notNull(),
  queryConfig: jsonb('query_config').notNull(),
  displayConfig: jsonb('display_config').default({}),
  sqlQuery: text('sql_query'),
  executedAt: timestamp('executed_at', { withTimezone: true }),
  dashboardId: uuid('dashboard_id').references(() => dashboards.id, { onDelete: 'set null' }),
});
