ALTER TABLE "offers" ALTER COLUMN "ride_preferences" SET DEFAULT 'non_fumeur';--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "preferred_amenities" SET DEFAULT 'non_fumeur';--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "non_smoking" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_name" text DEFAULT '' NOT NULL;