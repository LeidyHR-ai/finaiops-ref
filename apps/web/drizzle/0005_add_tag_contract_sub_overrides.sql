CREATE TABLE "tag_contract_sub_overrides" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"contract_id" uuid NOT NULL,
	"sub_account_id" text NOT NULL,
	"key_name" text NOT NULL,
	"afloja_requerida" boolean DEFAULT true NOT NULL,
	"notes" text,
	CONSTRAINT "tag_contract_sub_overrides_contract_sub_key_unique" UNIQUE("contract_id","sub_account_id","key_name")
);
--> statement-breakpoint
ALTER TABLE "tag_contract_sub_overrides" ADD CONSTRAINT "tag_contract_sub_overrides_contract_id_tag_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."tag_contracts"("id") ON DELETE cascade ON UPDATE no action;