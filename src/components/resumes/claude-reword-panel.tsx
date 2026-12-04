"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Sparkles } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { useAction } from "@/lib/hooks/use-action";
import { claudeJobStatusAction, rewordWithClaudeAction } from "@/server/actions/resumes";

export interface ClaudeJobView {
  id: string;
  status: "queued" | "running" | "done" | "failed" | "skipped";
  error: string | null;
  createdAt: Date;
  finishedAt: Date | null;
}

const ACTIVE = new Set(["queued", "running"]);

/**
 * Status of Claude Code rewording for one resume. Polls while a job is waiting,
 * and asks before reloading so unsaved edits are never thrown away.
 */
export function ClaudeRewordPanel({ resumeId, initial }: { resumeId: string; initial: ClaudeJobView | null }) {
  const qc = useQueryClient();
  const key = ["claude-job", resumeId];
  const [loadedAt] = React.useState(() => Date.now());
  const { data: job } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await claudeJobStatusAction(resumeId);
      if (!res.ok) throw new Error(res.error.message);
      return res.data;
    },
    initialData: initial,
    staleTime: 15_000,
    refetchInterval: (q) => (q.state.data && ACTIVE.has(q.state.data.status) ? 30_000 : false),
  });
  const reword = useAction(rewordWithClaudeAction, { onSuccess: (d) => qc.setQueryData(key, d) });
  const ask = (label: string) => (
    <Button size="sm" variant="secondary" loading={reword.pending} onClick={() => reword.run(resumeId)} className="shrink-0 self-start">
      <Sparkles /> {label}
    </Button>
  );

  if (!job) {
    return (
      <Alert tone="info" title="Reword with Claude" action={ask("Reword with Claude")}>
        Claude can tighten your bullets and summary for this job. Every change is checked against your profile, and your current version stays in the history.
      </Alert>
    );
  }
  if (ACTIVE.has(job.status)) {
    return (
      <Alert tone="info" title={job.status === "running" ? "Claude is rewording this resume" : "Waiting for Claude"}>
        This usually takes up to 15 minutes, and this message updates by itself. If you save your own changes first, Claude&apos;s version won&apos;t be applied.
      </Alert>
    );
  }
  if (job.status === "done") {
    const fresh = job.finishedAt && new Date(job.finishedAt).getTime() > loadedAt;
    return fresh ? (
      <Alert
        tone="success"
        title="Claude's version is ready"
        action={
          <Button size="sm" variant="secondary" className="shrink-0 self-start" onClick={() => window.location.reload()}>
            <RefreshCw /> Show it
          </Button>
        }
      >
        It was saved as a new version. Unsaved edits on this page will be lost when you open it.
      </Alert>
    ) : (
      <Alert tone="success" title="Reworded by Claude" action={ask("Reword again")}>
        Changes that added facts not in your profile were left out and are marked on the bullet.
      </Alert>
    );
  }
  return (
    <Alert tone={job.status === "failed" ? "warning" : "info"} title={job.status === "failed" ? "Claude couldn't reword this resume" : "Claude's version wasn't applied"} action={ask("Try again")}>
      {job.error ?? "Your wording is unchanged."}
    </Alert>
  );
}
