ALTER TABLE "leads" ADD COLUMN "terms_version" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "terms_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "terms_version" text;--> statement-breakpoint
-- Iscrizioni con password già fatte: la prova stava solo nel registro (`auth.signup`), che si cancella dopo 6 mesi.
UPDATE "users" u SET "terms_accepted_at" = a."created_at", "terms_version" = a."data"->>'terms'
FROM "audit_logs" a
WHERE a."action" = 'auth.signup' AND a."entity_id" = u."id"::text AND a."data" ? 'terms' AND u."terms_version" IS NULL;
