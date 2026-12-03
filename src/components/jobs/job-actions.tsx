"use client";
import { Play, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Tooltip } from "@/components/ui/tooltip";
import { useAction } from "@/lib/hooks/use-action";
import { reextractJobAction, runAnalysisAction } from "@/server/actions/jobs";
import { DEFAULT_WEIGHTS, type Weights } from "@/server/matching/engine";
import { DeleteJobButton } from "./delete-job-button";
import { useJobEditor } from "./job-context";
import { WeightsDialog, isDefaultWeights } from "./weights-dialog";

export function JobActions({ jobId, title, requirementCount, aiEnabled }: { jobId: string; title: string; requirementCount: number; aiEnabled: boolean }) {
  const router = useRouter();
  const { dirty } = useJobEditor();
  const [weights, setWeights] = React.useState<Weights>(DEFAULT_WEIGHTS);
  const run = useAction(runAnalysisAction, { onSuccess: (d) => router.push(`/dashboard/analysis/${d.id}`) });
  const reextract = useAction(reextractJobAction, {
    onSuccess: (d) => {
      toast.success("Requirements re-extracted");
      for (const w of d.warnings ?? []) toast.warning(w);
      router.refresh();
    },
  });

  const blockedReason = requirementCount === 0 ? "Add at least one requirement first." : dirty ? "Save your requirement changes first." : null;

  const runButton = (
    <Button
      loading={run.pending}
      aria-disabled={blockedReason ? true : undefined}
      onClick={() => {
        if (blockedReason) {
          toast.info(blockedReason);
          return;
        }
        void run.run(jobId, { weights: isDefaultWeights(weights) ? undefined : weights });
      }}
      className={blockedReason ? "opacity-60" : undefined}
    >
      <Play /> {run.pending ? "Analyzing…" : "Run match analysis"}
    </Button>
  );

  return (
    <>
      <DeleteJobButton id={jobId} title={title} redirectTo="/dashboard/jobs" variant="button" />
      <ConfirmDialog
        title="Re-extract requirements?"
        description={`The saved job text will be parsed again${aiEnabled ? " with AI" : " with rule-based parsing"}. Any edits you made to the requirements will be replaced.`}
        confirmLabel="Re-extract"
        tone="primary"
        onConfirm={async () => {
          await reextract.run(jobId);
        }}
        trigger={
          <Button variant="secondary" loading={reextract.pending}>
            <RefreshCw /> Re-extract
          </Button>
        }
      />
      <WeightsDialog value={weights} onChange={setWeights} />
      {blockedReason ? <Tooltip content={blockedReason}>{runButton}</Tooltip> : runButton}
    </>
  );
}
