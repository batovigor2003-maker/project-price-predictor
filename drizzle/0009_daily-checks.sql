CREATE TABLE "daily_checks" (
	"day" date NOT NULL,
	"origin_code" text NOT NULL,
	"destination_code" text NOT NULL,
	"source" text NOT NULL,
	"outcome" text NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "daily_checks_day_origin_code_destination_code_source_outcome_pk" PRIMARY KEY("day","origin_code","destination_code","source","outcome")
);
