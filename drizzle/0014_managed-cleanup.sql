ALTER TABLE "airhint_usage" ADD COLUMN "managed_cleanup" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "shared_forecasts" ADD COLUMN "managed_cleanup" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "airhint_usage" ALTER COLUMN "managed_cleanup" SET DEFAULT true;--> statement-breakpoint
ALTER TABLE "shared_forecasts" ALTER COLUMN "managed_cleanup" SET DEFAULT true;
