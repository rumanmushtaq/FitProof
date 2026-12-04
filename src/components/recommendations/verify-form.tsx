"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { applyServerErrors, firstError } from "@/components/profile/form-utils";
import { FormError } from "@/components/profile/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { ListInput } from "@/components/ui/list-input";
import { TagInput } from "@/components/ui/tag-input";
import { useAction } from "@/lib/hooks/use-action";
import { verifyProjectSchema, type VerifyProjectInput } from "@/lib/validation/recommendations";
import { verifyRecommendationAction } from "@/server/actions/recommendations";

/** Proof the user supplies before a finished idea becomes a verified project in their profile. */
export function VerifyForm({ id, suggestedSkills }: { id: string; suggestedSkills: string[] }) {
  const router = useRouter();
  const { register, control, handleSubmit, setError, formState: { errors } } = useForm<VerifyProjectInput, unknown, z.output<typeof verifyProjectSchema>>({
    resolver: zodResolver(verifyProjectSchema),
    defaultValues: { githubUrl: "", liveUrl: "", description: "", outcomes: [""], skills: suggestedSkills },
  });
  const verify = useAction(verifyRecommendationAction, {
    onSuccess: () => {
      toast.success("Verified and added to your projects");
      router.refresh();
    },
  });
  const onSubmit = handleSubmit(async (data) => {
    const res = await verify.run(id, data);
    if (!res.ok) applyServerErrors(setError, res.error);
  });
  const onlyRootError = errors.root?.server && Object.keys(errors).length === 1;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormError message={onlyRootError ? errors.root?.server?.message : undefined} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Repository URL" htmlFor="vf-github" required error={firstError(errors.githubUrl)}>
          <Input id="vf-github" inputMode="url" placeholder="https://github.com/you/project" aria-invalid={!!errors.githubUrl} {...register("githubUrl")} />
        </Field>
        <Field label="Live demo URL" htmlFor="vf-live" error={firstError(errors.liveUrl)} hint="Optional">
          <Input id="vf-live" inputMode="url" placeholder="https://…" aria-invalid={!!errors.liveUrl} {...register("liveUrl")} />
        </Field>
      </div>
      <Field label="What you built" htmlFor="vf-desc" required error={firstError(errors.description)} hint="In your own words. This text goes on your profile and resumes.">
        <Textarea id="vf-desc" aria-invalid={!!errors.description} {...register("description")} />
      </Field>
      <Field label="Results and finished features" htmlFor="vf-out" required error={firstError(errors.outcomes)} hint="One per line, e.g. “Consumers skip duplicate events (tested)”.">
        <Controller control={control} name="outcomes" render={({ field }) => (
          <ListInput id="vf-out" value={field.value ?? []} onChange={field.onChange} placeholder="A result you can show" addLabel="Add result" />
        )} />
      </Field>
      <Field label="Skills you actually used" htmlFor="vf-skills" required error={firstError(errors.skills)} hint="Remove any you didn't use. Only these count as evidence.">
        <Controller control={control} name="skills" render={({ field }) => (
          <TagInput id="vf-skills" value={field.value ?? []} onChange={field.onChange} invalid={!!errors.skills} />
        )} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={verify.pending}><ShieldCheck /> Verify and add to profile</Button>
      </div>
    </form>
  );
}
