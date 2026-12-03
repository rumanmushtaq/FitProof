"use client";
import { ChevronRight, FileText } from "lucide-react";
import Link from "next/link";
import { useJobEditor } from "@/components/jobs/job-context";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateResumeButton } from "./create-resume-button";

/** Job page: build a resume for this job, and list the ones already built. */
export function JobResumeCard({ jobId, requirementCount, profileEmpty, resumes }: { jobId: string; requirementCount: number; profileEmpty: boolean; resumes: { id: string; name: string; currentVersion: number }[] }) {
  const { dirty } = useJobEditor();
  const blocked = profileEmpty
    ? "Import your resumes or add roles and projects to your profile first."
    : requirementCount === 0
      ? "Add at least one requirement first."
      : dirty
        ? "Save your requirement changes first."
        : null;
  return (
    <Card className="border-primary/25">
      <CardHeader>
        <div>
          <CardTitle>Resume for this job</CardTitle>
          <CardDescription>Built from your profile around these requirements. Only real experience, most relevant first.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-3">
        <CreateResumeButton jobId={jobId} blockedReason={blocked} className="w-full" />
        {profileEmpty && (
          <p className="text-xs text-muted-foreground">
            Your profile is empty. <Link href="/dashboard/import" className="font-medium text-primary-soft-foreground hover:underline">Import your resumes</Link> first.
          </p>
        )}
        {resumes.length > 0 && (
          <ul className="-mx-2 flex flex-col">
            {resumes.map((r) => (
              <li key={r.id}>
                <Link href={`/dashboard/resumes/${r.id}`} className="flex items-center gap-2.5 rounded-md px-2 py-2 text-[13px] hover:bg-surface-2">
                  <FileText className="size-4 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="text-xs text-muted-foreground">v{r.currentVersion}</span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
