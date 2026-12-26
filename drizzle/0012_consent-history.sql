ALTER TABLE "analytics_consents" ADD COLUMN "history_key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "price_checks" ADD COLUMN "history_key" uuid;--> statement-breakpoint
ALTER TABLE "analytics_consents" ADD CONSTRAINT "analytics_consents_history_key_unique" UNIQUE("history_key");--> statement-breakpoint
ALTER TABLE "price_checks" ADD CONSTRAINT "price_checks_history_key_analytics_consents_history_key_fk" FOREIGN KEY ("history_key") REFERENCES "public"."analytics_consents"("history_key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "price_checks_history_key" ON "price_checks" USING btree ("history_key");
