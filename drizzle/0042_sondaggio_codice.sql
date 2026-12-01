ALTER TABLE "leads" ADD COLUMN "follow_up_token" text;--> statement-breakpoint
CREATE INDEX "leads_follow_up_token_idx" ON "leads" USING btree ("follow_up_token");