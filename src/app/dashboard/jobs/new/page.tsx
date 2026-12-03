import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NewJobForm } from "@/components/jobs/new-job-form";
import { PageHeader } from "@/components/ui/page-header";
import { aiAvailable } from "@/server/ai/provider";
import { requireUserPage } from "@/server/auth/session";

export const metadata: Metadata = { title: "Add job description" };

export default async function NewJobPage() {
  await requireUserPage();
  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/dashboard/jobs" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-3.5" aria-hidden /> Jobs & matching
          </Link>
        }
        title="Add a job description"
        description="We'll extract the requirements — skills, experience, responsibilities, education — so you can review them before running a match analysis."
      />
      <NewJobForm aiEnabled={aiAvailable("jd_extraction")} />
    </div>
  );
}
