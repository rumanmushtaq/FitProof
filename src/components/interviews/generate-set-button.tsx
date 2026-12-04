"use client";
import { MessagesSquare, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAction } from "@/lib/hooks/use-action";
import { generateInterviewSetAction } from "@/server/actions/interviews";

export function GenerateSetButton({ jobId, rebuild = false, size = "sm", variant = "secondary" }: { jobId: string; rebuild?: boolean; size?: "sm" | "md"; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const gen = useAction(generateInterviewSetAction, {
    onSuccess: (d) => {
      toast.success(`${d.count} practice questions ready${d.keptNotes ? ` · notes kept on ${d.keptNotes}` : ""}`);
      router.push(`/dashboard/interviews/${jobId}`);
      router.refresh();
    },
  });
  if (rebuild) {
    return (
      <ConfirmDialog
        title="Rebuild the questions?"
        description="Questions are rebuilt from the job and your current profile. Notes stay on any question that comes back unchanged. This uses one interview prep set from your plan."
        confirmLabel="Rebuild"
        tone="primary"
        onConfirm={async () => {
          await gen.run(jobId);
        }}
        trigger={<Button size={size} variant={variant} loading={gen.pending}><RefreshCw /> Rebuild questions</Button>}
      />
    );
  }
  return (
    <Button size={size} variant={variant} loading={gen.pending} onClick={() => void gen.run(jobId)}>
      <MessagesSquare /> {gen.pending ? "Building…" : "Start practice"}
    </Button>
  );
}
