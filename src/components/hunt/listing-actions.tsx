"use client";
import { Bookmark, BookmarkCheck, CheckCircle2, EyeOff, Eye, FileSearch, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/hooks/use-action";
import { analyzeListingAction, setListingStateAction } from "@/server/actions/job-hunt";

type State = "saved" | "hidden" | "applied" | null;

/** Buttons on one job in the feed. "Analyze" saves it as a job description and opens it. */
export function ListingActions({ id, url, state, jobId }: { id: string; url: string; state: State; jobId: string | null }) {
  const router = useRouter();
  const setState = useAction(setListingStateAction, { onSuccess: () => router.refresh() });
  const analyze = useAction(analyzeListingAction, {
    onSuccess: (d) => {
      for (const w of d.warnings) toast.warning(w);
      if (d.claude) toast.success("Resume ready. Claude is rewording it for this job; it updates in a few minutes.");
      router.push(d.resumeId ? `/dashboard/resumes/${d.resumeId}` : `/dashboard/jobs/${d.jobId}`);
    },
  });
  const toggle = (s: Exclude<State, null>) => setState.run(id, state === s ? null : s);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {jobId ? (
        <Button asChild size="sm">
          <Link href={`/dashboard/jobs/${jobId}`}><FileSearch /> Open job</Link>
        </Button>
      ) : (
        <Button size="sm" loading={analyze.pending} onClick={() => analyze.run(id)}>
          <FileSearch /> Tailor resume
        </Button>
      )}
      <Button asChild size="sm" variant="secondary">
        <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open job</a>
      </Button>
      <Button size="sm" variant="ghost" disabled={setState.pending} onClick={() => toggle("saved")} aria-pressed={state === "saved"}>
        {state === "saved" ? <BookmarkCheck className="text-primary" /> : <Bookmark />} {state === "saved" ? "Saved" : "Save"}
      </Button>
      <Button size="sm" variant="ghost" disabled={setState.pending} onClick={() => toggle("applied")} aria-pressed={state === "applied"}>
        <CheckCircle2 className={state === "applied" ? "text-success" : undefined} /> {state === "applied" ? "Applied" : "Mark applied"}
      </Button>
      <Button size="sm" variant="ghost" disabled={setState.pending} onClick={() => toggle("hidden")} aria-pressed={state === "hidden"}>
        {state === "hidden" ? <Eye /> : <EyeOff />} {state === "hidden" ? "Unhide" : "Hide"}
      </Button>
    </div>
  );
}
