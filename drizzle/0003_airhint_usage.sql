CREATE TABLE "airhint_usage" (
	"client" text NOT NULL,
	"day" date NOT NULL,
	"attempts" integer NOT NULL,
	CONSTRAINT "airhint_usage_client_day_pk" PRIMARY KEY("client","day")
);
