CREATE TABLE "allowed_users" (
	"email" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'approved' NOT NULL,
	"invited_by" text,
	"invited_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"notes" text
);
