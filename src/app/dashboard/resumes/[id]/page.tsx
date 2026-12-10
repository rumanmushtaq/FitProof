import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClaudeRewordPanel } from "@/components/resumes/claude-reword-panel";
import { DeleteResumeButton } from "@/components/resumes/delete-resume-button";
import { ResumeEditor } from "@/components/resumes/resume-editor";
import { PageHeader } from "@/components/ui/page-header";
import { AppError } from "@/lib/result";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { latestJob, rewriteViaHelper } from "@/server/services/claude-jobs";
import { getJob } from "@/server/services/jobs";
import { getResume, jobSkillsFor, listVersions } from "@/server/services/resumes";

export const metadata: Metadata = { title: "Resume" };

export default async function ResumePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUserPage();
  const db = await getDb();
  let resume: Awaited<ReturnType<typeof getResume>>;
  try {
    resume = await getResume(db, user.id, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  const versions = await listVersions(db, user.id, id);
  const jobExists = resume.jobId ? await getJob(db, user.id, resume.jobId).then(() => true, () => false) : false;
  const claude = jobExists && rewriteViaHelper();
  const claudeJob = claude ? await latestJob(db, user.id, id) : null;
  const jobSkills = jobExists && resume.jobId ? await jobSkillsFor(db, user.id, resume.jobId) : [];

  return (
    <div>
      <PageHeader
        className="mb-5"
        eyebrow={
          <Link href="/dashboard/resumes" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-3.5" aria-hidden /> Resumes
          </Link>
        }
        title={resume.content.target ? `Resume for ${resume.content.target.jobTitle}` : resume.name}
        description="Tick what to show, reorder, and edit wording. Everything comes from your profile. Changes are saved as a new version."
        actions={<DeleteResumeButton id={resume.id} name={resume.name} redirectTo="/dashboard/resumes" />}
      />
      {claude && <div className="mb-5"><ClaudeRewordPanel resumeId={resume.id} initial={claudeJob} /></div>}
      <ResumeEditor id={resume.id} name={resume.name} doc={resume.content} versions={versions} jobExists={jobExists} jobSkills={jobSkills} />
    </div>
  );
}
