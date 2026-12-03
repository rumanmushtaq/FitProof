"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, CircleDot, FileText, Link2, UserRound } from "lucide-react";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { TagInput } from "@/components/ui/tag-input";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";
import { profileSchema } from "@/lib/validation/profile";
import { updateProfileAction } from "@/server/actions/profile";
import { applyServerErrors, aria, firstError } from "./form-utils";
import { FormError } from "./shared";

type Values = z.input<typeof profileSchema>;

export interface ProfileFormValues {
  fullName: string;
  professionalEmail: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  currentTitle: string;
  yearsExperience: number | null;
  careerObjective: string;
  summary: string;
  preferredTitles: string[];
}

const TITLE_SUGGESTIONS = [
  "Software Engineer",
  "Senior Software Engineer",
  "Staff Engineer",
  "Frontend Engineer",
  "Backend Engineer",
  "Full-Stack Engineer",
  "Data Engineer",
  "Data Scientist",
  "Machine Learning Engineer",
  "DevOps Engineer",
  "Site Reliability Engineer",
  "Engineering Manager",
  "Product Manager",
  "Product Designer",
  "QA Engineer",
  "Mobile Engineer",
];

function CharCount({ value, max }: { value: string | null | undefined; max: number }) {
  const n = value?.length ?? 0;
  return (
    <span className={cn("tabular-nums", n > max && "text-danger")}>
      {n}/{max}
    </span>
  );
}

export function ProfileForm({ initial, isNew }: { initial: ProfileFormValues; isNew: boolean }) {
  const form = useForm<Values, unknown, z.output<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: initial,
    mode: "onTouched",
  });
  const { register, control, handleSubmit, reset, setError, formState } = form;
  const { errors, isDirty } = formState;
  const save = useAction(updateProfileAction, { success: "Profile saved" });

  const [summary, objective] = useWatch({ control, name: ["summary", "careerObjective"] });

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const onSubmit = handleSubmit(async (data) => {
    const submitted = form.getValues();
    const res = await save.run(data);
    if (res.ok) reset(submitted);
    else applyServerErrors(setError, res.error);
  });

  const err = (k: keyof Values) => firstError(errors[k]);
  const canSave = isDirty || isNew;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <FormError message={errors.root?.server?.message && !Object.keys(errors).some((k) => k !== "root") ? errors.root.server.message : undefined} />

      <Card id="personal" className="scroll-mt-24">
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground"><UserRound className="size-4" /></div>
            <div>
              <CardTitle>Personal information</CardTitle>
              <CardDescription>How recruiters reach you. Appears in the header of every generated resume.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="fullName" required error={err("fullName")} className="sm:col-span-2">
            <Input {...aria("fullName", err("fullName"))} autoComplete="name" {...register("fullName")} />
          </Field>
          <Field label="Professional email" htmlFor="professionalEmail" error={err("professionalEmail")} hint="Can differ from your sign-in email.">
            <Input {...aria("professionalEmail", err("professionalEmail"), true)} type="email" autoComplete="email" placeholder="you@example.com" {...register("professionalEmail")} />
          </Field>
          <Field label="Phone" htmlFor="phone" error={err("phone")}>
            <Input {...aria("phone", err("phone"))} type="tel" autoComplete="tel" placeholder="+1 555 010 0000" {...register("phone")} />
          </Field>
          <Field label="Location" htmlFor="location" error={err("location")} hint="City and country is enough, e.g. Berlin, Germany." className="sm:col-span-2">
            <Input {...aria("location", err("location"), true)} autoComplete="address-level2" {...register("location")} />
          </Field>
        </CardContent>
      </Card>

      <Card id="links" className="scroll-mt-24">
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground"><Link2 className="size-4" /></div>
            <div>
              <CardTitle>Online presence</CardTitle>
              <CardDescription>Full URLs starting with https://. Leave blank if you don&apos;t have one.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="LinkedIn" htmlFor="linkedinUrl" error={err("linkedinUrl")}>
            <Input {...aria("linkedinUrl", err("linkedinUrl"))} type="url" inputMode="url" placeholder="https://linkedin.com/in/…" {...register("linkedinUrl")} />
          </Field>
          <Field label="GitHub" htmlFor="githubUrl" error={err("githubUrl")}>
            <Input {...aria("githubUrl", err("githubUrl"))} type="url" inputMode="url" placeholder="https://github.com/…" {...register("githubUrl")} />
          </Field>
          <Field label="Portfolio / website" htmlFor="portfolioUrl" error={err("portfolioUrl")} className="sm:col-span-2">
            <Input {...aria("portfolioUrl", err("portfolioUrl"))} type="url" inputMode="url" placeholder="https://…" {...register("portfolioUrl")} />
          </Field>
        </CardContent>
      </Card>

      <Card id="summary" className="scroll-mt-24">
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-foreground"><FileText className="size-4" /></div>
            <div>
              <CardTitle>Professional summary</CardTitle>
              <CardDescription>Your positioning. Resume generation rewrites this text but never adds facts that aren&apos;t here.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <Field label="Current designation" htmlFor="currentTitle" error={err("currentTitle")}>
            <Input {...aria("currentTitle", err("currentTitle"))} placeholder="e.g. Senior Backend Engineer" autoComplete="organization-title" {...register("currentTitle")} />
          </Field>
          <Field label="Years of experience" htmlFor="yearsExperience" error={err("yearsExperience")}>
            <Input
              {...aria("yearsExperience", err("yearsExperience"))}
              type="number"
              inputMode="decimal"
              min={0}
              max={60}
              step={0.5}
              {...register("yearsExperience", { setValueAs: (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v)) })}
            />
          </Field>
          <Field label="Professional summary" htmlFor="summaryText" error={err("summary")} hint={<CharCount value={summary} max={2000} />} className="sm:col-span-2">
            <Textarea {...aria("summaryText", err("summary"), true)} rows={5} placeholder="2–4 sentences on what you do, for whom, and the results you've delivered." {...register("summary")} />
          </Field>
          <Field label="Career objective" htmlFor="careerObjective" error={err("careerObjective")} hint={<CharCount value={objective} max={1000} />} className="sm:col-span-2">
            <Textarea {...aria("careerObjective", err("careerObjective"), true)} rows={3} placeholder="The role and environment you're aiming for next." {...register("careerObjective")} />
          </Field>
          <Field label="Preferred job titles" htmlFor="preferredTitles" error={err("preferredTitles")} hint="Up to 10. Press Enter or comma to add." className="sm:col-span-2">
            <Controller
              control={control}
              name="preferredTitles"
              render={({ field }) => (
                <TagInput id="preferredTitles" value={field.value ?? []} onChange={field.onChange} max={10} suggestions={TITLE_SUGGESTIONS} placeholder="e.g. Staff Engineer" invalid={!!err("preferredTitles")} />
              )}
            />
          </Field>
        </CardContent>
      </Card>

      <div className="sticky bottom-4 z-20">
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface/95 px-4 py-3 shadow-md backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-[13px]" aria-live="polite">
            {canSave ? (
              <>
                <CircleDot className="size-4 text-warning-ink" aria-hidden />
                <span className="font-medium">{isDirty ? "Unsaved changes" : "Profile not saved yet"}</span>
              </>
            ) : (
              <>
                <CircleCheck className="size-4 text-success" aria-hidden />
                <span className="text-muted-foreground">All changes saved</span>
              </>
            )}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" disabled={!isDirty || save.pending} onClick={() => reset()}>
              Discard
            </Button>
            <Button type="submit" loading={save.pending} disabled={!canSave}>
              Save profile
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
