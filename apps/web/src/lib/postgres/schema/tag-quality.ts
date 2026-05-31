import {
  pgTable,
  text,
  jsonb,
  timestamp,
  uuid,
  integer,
  numeric,
  boolean,
  unique,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const consistencyFindings = pgTable('consistency_findings', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v4()`),
  tagKey: text('tag_key').notNull(),
  scopeSubAccountId: text('scope_sub_account_id'),
  scopePeriodStart: timestamp('scope_period_start', { withTimezone: true, mode: 'date' }).notNull(),
  detectedAt: timestamp('detected_at', { withTimezone: true }).notNull().defaultNow(),
  detectionMethod: text('detection_method', { enum: ['algorithmic', 'llm', 'hybrid'] }).notNull(),
  clusterMembers: jsonb('cluster_members').notNull(),
  proposedCanonical: text('proposed_canonical').notNull(),
  confidence: integer('confidence').notNull(),
  aiRationale: text('ai_rationale'),
  estimatedImpactUsd: numeric('estimated_impact_usd', { precision: 14, scale: 2 }),
  userDecision: text('user_decision', {
    enum: ['pending', 'confirmed', 'rejected', 'modified'],
  })
    .notNull()
    .default('pending'),
  userCanonicalOverride: text('user_canonical_override'),
  userDecidedBy: uuid('user_decided_by').references(() => users.id),
  userDecidedAt: timestamp('user_decided_at', { withTimezone: true }),
  userNotes: text('user_notes'),
});

export const tagQualityRuns = pgTable('tag_quality_runs', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v4()`),
  scope: jsonb('scope').notNull(),
  score: integer('score'),
  findingsCount: integer('findings_count').notNull().default(0),
  executedAt: timestamp('executed_at', { withTimezone: true }).notNull().defaultNow(),
  durationMs: integer('duration_ms'),
  costUsd: numeric('cost_usd', { precision: 8, scale: 4 }),
});

export const tagValidationRules = pgTable('tag_validation_rules', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v4()`),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
  tagKey: text('tag_key').notNull(),
  isRequired: boolean('is_required').notNull().default(false),
  allowedValues: jsonb('allowed_values'),
  namingRegex: text('naming_regex'),
  weightInScore: integer('weight_in_score').notNull().default(10),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tagContracts = pgTable(
  'tag_contracts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuid_generate_v4()`),
    tenantId: text('tenant_id').notNull(),
    version: integer('version').notNull(),
    signedAt: timestamp('signed_at', { withTimezone: true }).notNull().defaultNow(),
    signedBy: uuid('signed_by').references(() => users.id),
    status: text('status', { enum: ['draft', 'active', 'superseded'] })
      .notNull()
      .default('active'),
    notes: text('notes'),
  },
  (t) => ({
    tenantVersionUnique: unique('tag_contracts_tenant_version_unique').on(t.tenantId, t.version),
  }),
);

export const tagContractKeys = pgTable(
  'tag_contract_keys',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuid_generate_v4()`),
    contractId: uuid('contract_id')
      .notNull()
      .references(() => tagContracts.id, { onDelete: 'cascade' }),
    keyName: text('key_name').notNull(),
    isRequired: boolean('is_required').notNull().default(false),
  },
  (t) => ({
    contractKeyUnique: unique('tag_contract_keys_contract_key_unique').on(t.contractId, t.keyName),
  }),
);

export const tagContractValues = pgTable('tag_contract_values', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuid_generate_v4()`),
  contractKeyId: uuid('contract_key_id')
    .notNull()
    .references(() => tagContractKeys.id, { onDelete: 'cascade' }),
  valueName: text('value_name'),
  isOpenSet: boolean('is_open_set').notNull().default(false),
});

export const tagContractSubOverrides = pgTable(
  'tag_contract_sub_overrides',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuid_generate_v4()`),
    contractId: uuid('contract_id')
      .notNull()
      .references(() => tagContracts.id, { onDelete: 'cascade' }),
    subAccountId: text('sub_account_id').notNull(),
    keyName: text('key_name').notNull(),
    aflojaRequerida: boolean('afloja_requerida').notNull().default(true),
    notes: text('notes'),
  },
  (t) => ({
    contractSubKeyUnique: unique('tag_contract_sub_overrides_contract_sub_key_unique').on(
      t.contractId,
      t.subAccountId,
      t.keyName,
    ),
  }),
);
