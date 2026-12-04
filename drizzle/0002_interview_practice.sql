ALTER TABLE "interview_questions" ADD COLUMN "talking_points" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "interview_questions" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "interview_questions" ADD COLUMN "practiced" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "interview_questions" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;