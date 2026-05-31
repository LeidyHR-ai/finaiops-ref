CREATE TABLE "tag_contract_keys" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"contract_id" uuid NOT NULL,
	"key_name" text NOT NULL,
	"is_required" boolean DEFAULT false NOT NULL,
	CONSTRAINT "tag_contract_keys_contract_key_unique" UNIQUE("contract_id","key_name")
);
--> statement-breakpoint
ALTER TABLE "tag_contract_keys" ADD CONSTRAINT "tag_contract_keys_contract_id_tag_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."tag_contracts"("id") ON DELETE cascade ON UPDATE no action;