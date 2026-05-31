ALTER TABLE "tag_validation_rules" DROP CONSTRAINT IF EXISTS "tag_validation_rules_owner_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "tag_validation_rules" DROP COLUMN "owner_id";
--> statement-breakpoint
ALTER TABLE "tag_validation_rules" ADD COLUMN "tenant_id" text NOT NULL DEFAULT 'TI724';
--> statement-breakpoint
ALTER TABLE "tag_validation_rules" ALTER COLUMN "tenant_id" DROP DEFAULT;
