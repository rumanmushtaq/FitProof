import { ChevronRight, FileText, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CreateResumeFromJob } from "@/components/resumes/create-resume-button";
import { DeleteResumeButton } from "@/components/resumes/delete-resume-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { checkResumeQuality } from "@/lib/resume/quality";
import { resumeDocumentSchema } from "@/lib/resume/schema";
import { formatDate } from "@/lib/utils";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listJobs } from "@/server/services/jobs";
import { getFullProfile } from "@/server/services/profile";
import { listResumes } from "@/server/services/resumes";

export const metadata: Metadata = { title: "Resumes" };

export default async function ResumesPage() {
  const user = await requireUserPage();
  const db = await getDb();
  const [resumes, jobs, profile] = await Promise.all([listResumes(db, user.id), listJobs(db, user.id), getFullProfile(db, user.id)]);
  const profileEmpty = !profile.experiences.length && !profile.projects.length;

  return (
    <div>
      <PageHeader
        title="Resumes"
        description="Every resume here is built for one job from your profile: the most relevant roles, bullets, projects and skills first. Nothing is made up."
        actions={jobs.length > 0 && !profileEmpty ? <CreateResumeFromJob jobs={jobs.map((j) => ({ id: j.id, title: j.title, company: j.company }))} /> : undefined}
      />

      {profileEmpty ? (
        <EmptyState
          icon={Upload}
          title="Start by importing your resumes"
          description="Upload your existing resumes and we'll build your profile from them. Then add a job and create a resume for it."
          action={<Link href="/dashboard/import" className={buttonVariants()}>Import resumes</Link>}
        />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Add a job description first"
          description="Paste or upload a job posting. We'll extract what it asks for and build a resume around it."
          action={<Link href="/dashboard/jobs/new" className={buttonVariants()}>Add a job description</Link>}
        />
      ) : resumes.length === 0 ? (
        <EmptyState icon={FileText} title="No resumes yet" description="Choose a job above and create your first tailored resume." />
      ) : (
        <Card>
          <CardContent className="py-1">
            <ul className="divide-y divide-border">
              {resumes.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <Link href={`/dashboard/resumes/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-1 py-1.5 hover:bg-surface-2">
                    <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-soft-foreground"><FileText className="size-4" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        <span className="capitalize">{r.template}</span> template · version {r.currentVersion} · updated {formatDate(r.updatedAt, { month: "short", day: "numeric" })}
                      </span>
                    </span>
                    <span className="hidden shrink-0 text-right sm:block">
                      <span className="block text-sm font-semibold tabular-nums">{qualityScore(r.content)}</span>
                      <span className="block text-[11px] text-muted-foreground">Quality</span>
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </Link>
                  <DeleteResumeButton id={r.id} name={r.name} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function qualityScore(content: unknown) {
  const doc = resumeDocumentSchema.safeParse(content);
  return doc.success ? checkResumeQuality(doc.data).score : "—";
}
