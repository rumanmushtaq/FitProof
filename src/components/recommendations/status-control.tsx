"use client";
import { ArrowLeft, CheckCheck, Hammer, ListChecks } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAction } from "@/lib/hooks/use-action";
import type { RecommendationStatus } from "@/lib/validation/recommendations";
import { changeRecommendationStatusAction, deleteRecommendationAction } from "@/server/actions/recommendations";

const NEXT: Partial<Record<RecommendationStatus, { to: "planned" | "in_progress" | "completed"; label: string; icon: typeof Hammer }>> = {
  recommended: { to: "planned", label: "Plan this project", icon: ListChecks },
  planned: { to: "in_progress", label: "Start building", icon: Hammer },
  in_progress: { to: "completed", label: "Mark as finished", icon: CheckCheck },
};
const PREV: Partial<Record<RecommendationStatus, "recommended" | "planned" | "in_progress">> = {
  planned: "recommended",
  in_progress: "planned",
  completed: "in_progress",
};

export function StatusControl({ id, status }: { id: string; status: RecommendationStatus }) {
  const router = useRouter();
  const change = useAction(changeRecommendationStatusAction, { onSuccess: () => router.refresh() });
  const next = NEXT[status];
  const prev = PREV[status];
  return (
    <div className="flex flex-wrap items-center gap-2">
      {prev && (
        <Button variant="ghost" size="sm" disabled={change.pending} onClick={() => void change.run(id, { status: prev })}>
          <ArrowLeft /> Move back
        </Button>
      )}
      {next && (
        <Button size="sm" loading={change.pending} onClick={() => void change.run(id, { status: next.to })}>
          <next.icon /> {next.label}
        </Button>
      )}
    </div>
  );
}

export function DeleteIdeaButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const del = useAction(deleteRecommendationAction, { success: "Idea removed", onSuccess: () => router.push("/dashboard/recommendations") });
  return (
    <ConfirmDialog
      title="Remove this idea?"
      description={`"${title}" and its progress history will be removed. A project already added to your profile stays there.`}
      confirmLabel="Remove"
      onConfirm={async () => {
        await del.run(id);
      }}
      trigger={<Button variant="ghost" loading={del.pending}>Remove idea</Button>}
    />
  );
}
