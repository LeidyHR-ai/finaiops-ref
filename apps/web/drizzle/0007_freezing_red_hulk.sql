-- Issue 1/7 (C1) — tenant_id ahora vive en la sesión, no en env.
-- Schema declara la columna sin DEFAULT (la app debe explicitar el tenant
-- al insertar). Backfill seguro hoy: solo existe un tenant ('TI724').
-- Estrategia: ADD COLUMN con DEFAULT para no romper rows existentes,
-- luego DROP DEFAULT para que futuros INSERT sin tenant_id fallen.

ALTER TABLE "users" ADD COLUMN "tenant_id" text NOT NULL DEFAULT 'TI724';--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "tenant_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "allowed_users" ADD COLUMN "tenant_id" text NOT NULL DEFAULT 'TI724';--> statement-breakpoint
ALTER TABLE "allowed_users" ALTER COLUMN "tenant_id" DROP DEFAULT;
