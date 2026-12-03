"use client";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAction } from "@/lib/hooks/use-action";
import { deleteJobAction } from "@/server/actions/jobs";

export function DeleteJobButton({ id, title, redirectTo, variant = "icon" }: { id: string; title: string; redirectTo?: string; variant?: "icon" | "button" }) {
  const router = useRouter();
  const { run } = useAction(deleteJobAction, {
    success: "Job description deleted",
    onSuccess: () => (redirectTo ? router.push(redirectTo) : router.refresh()),
  });
  return (
    <ConfirmDialog
      title="Delete this job description?"
      description={`"${title}" and its extracted requirements will be removed from your saved jobs. Past analyses for it will no longer be listed.`}
      confirmLabel="Delete job"
      onConfirm={async () => {
        await run(id);
      }}
      trigger={
        variant === "icon" ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${title}`}>
            <Trash2 />
          </Button>
        ) : (
          <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
            <Trash2 /> Delete
          </Button>
        )
      }
    />
  );
}
