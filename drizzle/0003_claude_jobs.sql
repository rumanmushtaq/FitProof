CREATE TABLE "claude_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"resume_id" uuid NOT NULL,
	"kind" text DEFAULT 'resume_rewrite' NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"base_version" integer NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "claude_jobs" ADD CONSTRAINT "claude_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claude_jobs" ADD CONSTRAINT "claude_jobs_resume_id_resumes_id_fk" FOREIGN KEY ("resume_id") REFERENCES "public"."resumes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "claude_jobs_status_idx" ON "claude_jobs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "claude_jobs_resume_idx" ON "claude_jobs" USING btree ("resume_id","created_at");