CREATE TABLE "api_calls" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"provider" text NOT NULL,
	"http_status" integer,
	"cost" real,
	"currency" text
);
--> statement-breakpoint
CREATE TABLE "price_checks" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"origin_code" text NOT NULL,
	"destination_code" text NOT NULL,
	"airline" text NOT NULL,
	"departure_date" date NOT NULL,
	"return_date" date,
	"amount_rub" double precision NOT NULL,
	"source" text NOT NULL,
	"outcome" text NOT NULL,
	"suggestion" text,
	"drop_probability" real,
	"min_price_rub" double precision,
	"max_price_rub" double precision,
	"utm" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX "api_calls_created_at" ON "api_calls" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "price_checks_created_at" ON "price_checks" USING btree ("created_at");