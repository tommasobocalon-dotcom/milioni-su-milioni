CREATE TABLE "partner_views" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" uuid NOT NULL,
	"admin_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"opened_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "partner_views" ADD CONSTRAINT "partner_views_partner_id_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_views" ADD CONSTRAINT "partner_views_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "partner_views_partner_idx" ON "partner_views" USING btree ("partner_id");--> statement-breakpoint
-- Come le altre tabelle (0004): chiusa alla Data API di Supabase; geco_partner non ha permessi qui, la legge solo l'app.
ALTER TABLE "partner_views" ENABLE ROW LEVEL SECURITY;
