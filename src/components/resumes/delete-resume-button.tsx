"use client";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAction } from "@/lib/hooks/use-action";
import { deleteResumeAction } from "@/server/actions/resumes";

export function DeleteResumeButton({ id, name, redirectTo }: { id: string; name: string; redirectTo?: string }) {
  const router = useRouter();
  const del = useAction(deleteResumeAction, {
    onSuccess: () => {
      toast.success("Resume deleted");
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    },
  });
  return (
    <ConfirmDialog
      title="Delete this resume?"
      description={`"${name}" and its versions will be removed. Your profile is not affected.`}
      onConfirm={async () => {
        await del.run(id);
      }}
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${name}`} loading={del.pending}>
          <Trash2 />
        </Button>
      }
    />
  );
}
