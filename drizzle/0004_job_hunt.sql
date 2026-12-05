CREATE TABLE "hunt_companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ats" text NOT NULL,
	"token" text NOT NULL,
	"name" text NOT NULL,
	"added_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hunt_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sources" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"added" integer DEFAULT 0 NOT NULL,
	"seen" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_listing_states" (
	"user_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"status" text NOT NULL,
	"job_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"dup_key" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"region" text DEFAULT '' NOT NULL,
	"open_to_pakistan" boolean DEFAULT false NOT NULL,
	"remote" boolean DEFAULT true NOT NULL,
	"salary" text,
	"description" text DEFAULT '' NOT NULL,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"posted_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "feed_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hunt_companies" ADD CONSTRAINT "hunt_companies_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_listing_states" ADD CONSTRAINT "job_listing_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_listing_states" ADD CONSTRAINT "job_listing_states_listing_id_job_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."job_listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_listing_states" ADD CONSTRAINT "job_listing_states_job_id_job_descriptions_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job_descriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hunt_companies_ats_token_idx" ON "hunt_companies" USING btree ("ats","token");--> statement-breakpoint
CREATE UNIQUE INDEX "job_listing_states_pk" ON "job_listing_states" USING btree ("user_id","listing_id");--> statement-breakpoint
CREATE UNIQUE INDEX "job_listings_source_ext_idx" ON "job_listings" USING btree ("source","external_id");--> statement-breakpoint
CREATE INDEX "job_listings_first_seen_idx" ON "job_listings" USING btree ("first_seen_at");--> statement-breakpoint
CREATE INDEX "job_listings_dup_idx" ON "job_listings" USING btree ("dup_key");--> statement-breakpoint
-- Company career pages to start with (checked to answer on 2026-12-06). Users can add more on the Job feed page.
INSERT INTO "hunt_companies" ("ats", "token", "name") VALUES
  ('greenhouse', 'gitlab', 'GitLab'),
  ('greenhouse', 'vercel', 'Vercel'),
  ('greenhouse', 'canonical', 'Canonical'),
  ('greenhouse', 'airtable', 'Airtable'),
  ('greenhouse', 'figma', 'Figma'),
  ('ashby', 'supabase', 'Supabase'),
  ('ashby', 'posthog', 'PostHog'),
  ('ashby', 'linear', 'Linear'),
  ('ashby', 'zapier', 'Zapier'),
  ('ashby', 'ramp', 'Ramp'),
  ('lever', 'toptal', 'Toptal'),
  ('lever', 'binance', 'Binance')
ON CONFLICT DO NOTHING;
