import { pgTable, text, jsonb, timestamp, boolean, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const azureInventory = pgTable(
  'azure_inventory',
  {
    resourceId: text('resource_id').primaryKey(),
    tenantId: text('tenant_id').notNull().default('TI724'),
    name: text('name').notNull(),
    type: text('type').notNull(),
    typeFriendly: text('type_friendly'),
    sku: text('sku'),
    subscriptionId: text('subscription_id').notNull(),
    subscriptionName: text('subscription_name').notNull(),
    resourceGroup: text('resource_group').notNull(),
    location: text('location'),
    powerState: text('power_state'),
    provisioningState: text('provisioning_state'),
    createdAt: timestamp('created_at', { withTimezone: true }),
    tags: jsonb('tags').default(sql`'{}'::jsonb`),
    propertiesBlob: jsonb('properties_blob'),
    stillExists: boolean('still_exists').notNull().default(true),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantIdx: index('azure_inventory_tenant_id_idx').on(t.tenantId),
    subscriptionIdx: index('azure_inventory_subscription_id_idx').on(t.subscriptionId),
    typeIdx: index('azure_inventory_type_idx').on(t.type),
    stillExistsIdx: index('azure_inventory_still_exists_idx').on(t.stillExists),
    createdAtIdx: index('azure_inventory_created_at_idx').on(t.createdAt),
  }),
);
