CREATE TABLE "daily_utm_openings" (
	"day" date NOT NULL,
	"utm" jsonb NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "daily_utm_openings_day_utm_pk" PRIMARY KEY("day","utm")
);
