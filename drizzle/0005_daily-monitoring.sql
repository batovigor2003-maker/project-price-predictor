CREATE TABLE "monitor_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"route" text NOT NULL,
	"status" integer NOT NULL,
	"duration" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monitor_samples" (
	"minute" timestamp with time zone PRIMARY KEY NOT NULL,
	"healthy" boolean,
	"cpu" real,
	"ram" real,
	"disk" real
);
--> statement-breakpoint
CREATE TABLE "report_days" (
	"day" date PRIMARY KEY NOT NULL,
	"captcha" integer DEFAULT 0 NOT NULL,
	"captcha_429" integer DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "monitor_requests_time" ON "monitor_requests" USING btree ("recorded_at");