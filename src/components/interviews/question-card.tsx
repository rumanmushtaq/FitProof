"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, ChevronDown, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { applyServerErrors, firstError } from "@/components/profile/form-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";
import { interviewNotesSchema, type InterviewNotesInput } from "@/lib/validation/interviews";
import { saveInterviewNotesAction } from "@/server/actions/interviews";

export interface QuestionItem {
  id: string;
  question: string;
  groundedIn: string | null;
  talkingPoints: string[];
  notes: string | null;
  practiced: boolean;
}

export function QuestionCard({ item, index, category }: { item: QuestionItem; index: number; category: string }) {
  const router = useRouter();
  const { register, handleSubmit, setError, reset, formState: { errors, isDirty } } = useForm<InterviewNotesInput, unknown, z.output<typeof interviewNotesSchema>>({
    resolver: zodResolver(interviewNotesSchema),
    defaultValues: { notes: item.notes ?? "", practiced: item.practiced },
  });
  const save = useAction(saveInterviewNotesAction, { success: "Saved" });
  const onSubmit = handleSubmit(async (data) => {
    const res = await save.run(item.id, data);
    if (res.ok) {
      reset(data);
      router.refresh();
    } else applyServerErrors(setError, res.error);
  });
  const fid = `q-${item.id}`;

  return (
    <details className="group rounded-lg border border-border bg-surface open:shadow-xs">
      <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <span className="mt-0.5 w-6 shrink-0 text-sm text-muted-foreground tabular-nums">{index}.</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium leading-snug">{item.question}</span>
          <span className="mt-1 block text-xs text-muted-foreground">
            <span className="font-medium text-foreground/70">{category}</span>
            {item.groundedIn && <> · Based on: {item.groundedIn}</>}
          </span>
        </span>
        {item.practiced && <Badge tone="success" className="shrink-0"><CheckCircle2 /> Practiced</Badge>}
        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="flex flex-col gap-4 border-t border-border px-4 py-4 sm:pl-13">
        {item.talkingPoints.length > 0 && (
          <div>
            <h4 className="mb-1.5 text-sm font-medium text-muted-foreground">What to cover</h4>
            <ul className="flex flex-col gap-1.5 text-[13.5px]">
              {item.talkingPoints.map((p) => (
                <li key={p} className="flex gap-2"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-highlight" /> <span className="min-w-0">{p}</span></li>
              ))}
            </ul>
          </div>
        )}
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
          <Field label="Your answer notes" htmlFor={`${fid}-notes`} error={firstError(errors.notes) ?? (errors.root?.server?.message)} hint="Only you can see these.">
            <Textarea id={`${fid}-notes`} placeholder="Jot down the story you'll tell: situation, what you did, the result." aria-invalid={!!errors.notes} {...register("notes")} />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor={`${fid}-done`} className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input id={`${fid}-done`} type="checkbox" className="size-4 accent-[var(--primary)]" {...register("practiced")} />
              I&apos;ve practiced this answer out loud
            </label>
            <Button type="submit" size="sm" variant={isDirty ? "primary" : "secondary"} loading={save.pending} disabled={!isDirty} className={cn(!isDirty && "opacity-70")}>
              <Save /> {isDirty ? "Save" : "Saved"}
            </Button>
          </div>
        </form>
      </div>
    </details>
  );
}
