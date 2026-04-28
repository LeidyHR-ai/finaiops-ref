import { pgTable, text, jsonb, timestamp, uuid, boolean } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const dashboards = pgTable('dashboards', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  isSystem: boolean('is_system').notNull().default(false),
  isPinned: boolean('is_pinned').notNull().default(false),
  slug: text('slug'),
  defaultFilters: jsonb('default_filters').default({}),
  layout: jsonb('layout').default({}),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const dashboardCharts = pgTable('dashboard_charts', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v7()`),
  dashboardId: uuid('dashboard_id')
    .notNull()
    .references(() => dashboards.id, { onDelete: 'cascade' }),
  chartType: text('chart_type').notNull(),
  title: text('title').notNull(),
  queryConfig: jsonb('query_config').notNull(),
  displayConfig: jsonb('display_config').default({}),
  position: jsonb('position').notNull(),
  source: text('source', { enum: ['system', 'user', 'ai'] })
    .notNull()
    .default('user'),
  generatedChartId: uuid('generated_chart_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Dashboard = typeof dashboards.$inferSelect;
export type DashboardChart = typeof dashboardCharts.$inferSelect;
