CREATE TABLE "shared_forecasts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fare" jsonb NOT NULL,
	"original_result" jsonb NOT NULL,
	"latest_result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"shared_at" timestamp with time zone,
	"refreshed_at" timestamp with time zone
);
