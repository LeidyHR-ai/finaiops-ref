CREATE TABLE "azure_inventory" (
	"resource_id" text PRIMARY KEY NOT NULL,
	"tenant_id" text DEFAULT 'TI724' NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"type_friendly" text,
	"sku" text,
	"subscription_id" text NOT NULL,
	"subscription_name" text NOT NULL,
	"resource_group" text NOT NULL,
	"location" text,
	"power_state" text,
	"provisioning_state" text,
	"created_at" timestamp with time zone,
	"tags" jsonb DEFAULT '{}'::jsonb,
	"properties_blob" jsonb,
	"still_exists" boolean DEFAULT true NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "azure_inventory_tenant_id_idx" ON "azure_inventory" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "azure_inventory_subscription_id_idx" ON "azure_inventory" USING btree ("subscription_id");--> statement-breakpoint
CREATE INDEX "azure_inventory_type_idx" ON "azure_inventory" USING btree ("type");--> statement-breakpoint
CREATE INDEX "azure_inventory_still_exists_idx" ON "azure_inventory" USING btree ("still_exists");--> statement-breakpoint
CREATE INDEX "azure_inventory_created_at_idx" ON "azure_inventory" USING btree ("created_at");