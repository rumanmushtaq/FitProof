"use client";
import { Lightbulb } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/hooks/use-action";
import { generateRecommendationsAction } from "@/server/actions/recommendations";

export function GenerateIdeasButton({ analysisId, size = "sm", variant = "secondary", label = "Get project ideas" }: {
  analysisId: string; size?: "sm" | "md"; variant?: "primary" | "secondary"; label?: string;
}) {
  const router = useRouter();
  const gen = useAction(generateRecommendationsAction, {
    onSuccess: (d) => {
      if (d.ids.length) {
        toast.success(d.ids.length === 1 ? "1 project idea added" : `${d.ids.length} project ideas added`);
        router.push(d.ids.length === 1 ? `/dashboard/recommendations/${d.ids[0]}` : "/dashboard/recommendations");
      } else {
        toast.info("You already have every idea we can suggest for these gaps.");
        router.push("/dashboard/recommendations");
      }
    },
  });
  return (
    <Button size={size} variant={variant} loading={gen.pending} onClick={() => void gen.run(analysisId)}>
      <Lightbulb /> {gen.pending ? "Finding ideas…" : label}
    </Button>
  );
}
