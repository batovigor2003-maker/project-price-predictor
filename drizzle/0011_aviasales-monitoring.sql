ALTER TABLE "api_calls" ADD COLUMN "duration_ms" integer;--> statement-breakpoint
ALTER TABLE "api_calls" ADD COLUMN "outcome" text;--> statement-breakpoint
INSERT INTO daily_events (day,event,count) VALUES ((now() AT TIME ZONE 'Europe/Moscow')::date,'travelpayouts_started',0);
