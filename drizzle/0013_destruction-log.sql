CREATE TABLE "destruction_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_ref" uuid NOT NULL,
	"category" text NOT NULL,
	"reason" text NOT NULL,
	"destroyed_at" timestamp with time zone DEFAULT now() NOT NULL
);
