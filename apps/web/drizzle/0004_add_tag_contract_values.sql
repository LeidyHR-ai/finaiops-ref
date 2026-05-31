CREATE TABLE "tag_contract_values" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"contract_key_id" uuid NOT NULL,
	"value_name" text,
	"is_open_set" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tag_contract_values" ADD CONSTRAINT "tag_contract_values_contract_key_id_tag_contract_keys_id_fk" FOREIGN KEY ("contract_key_id") REFERENCES "public"."tag_contract_keys"("id") ON DELETE cascade ON UPDATE no action;