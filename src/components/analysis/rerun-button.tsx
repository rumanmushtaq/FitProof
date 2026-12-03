"use client";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/hooks/use-action";
import { runAnalysisAction } from "@/server/actions/jobs";
import type { Weights } from "@/server/matching/engine";

/** Re-runs the analysis for the same job with the same weights, then opens the new report. */
export function RerunButton({ jobId, weights, disabled }: { jobId: string; weights: Weights | null; disabled?: boolean }) {
  const router = useRouter();
  const { run, pending } = useAction(runAnalysisAction, {
    onSuccess: (d) => {
      toast.success("Analysis updated with your latest profile");
      router.push(`/dashboard/analysis/${d.id}`);
    },
  });
  return (
    <Button variant="secondary" loading={pending} disabled={disabled} onClick={() => void run(jobId, weights ? { weights } : {})}>
      {!pending && <RefreshCw />} {pending ? "Re-running…" : "Re-run analysis"}
    </Button>
  );
}
