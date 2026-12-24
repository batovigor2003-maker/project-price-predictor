CREATE TABLE "api_alerts" (
	"provider" text NOT NULL,
	"period" date NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_alerts_provider_period_kind_pk" PRIMARY KEY("provider","period","kind")
);
--> statement-breakpoint
CREATE TABLE "api_usage" (
	"provider" text NOT NULL,
	"period" date NOT NULL,
	"kind" text NOT NULL,
	"total" integer NOT NULL,
	CONSTRAINT "api_usage_provider_period_kind_pk" PRIMARY KEY("provider","period","kind")
);
