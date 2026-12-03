"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Award, Briefcase, GraduationCap, ListChecks, Plus, Sparkles, Trash2, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useFieldArray, useForm, type FieldPath } from "react-hook-form";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";
import { updateJobAction } from "@/server/actions/jobs";
import { useJobEditor } from "./job-context";
import { SENIORITY_OPTIONS } from "./labels";

type Kind = "skill" | "experience" | "responsibility" | "education" | "certification";
type Importance = "required" | "preferred";

const GROUPS: { kind: Kind; label: string; icon: LucideIcon; placeholder: string; yearsHint: boolean }[] = [
  { kind: "skill", label: "Skills", icon: Sparkles, placeholder: "e.g. TypeScript", yearsHint: true },
  { kind: "experience", label: "Experience", icon: Briefcase, placeholder: "e.g. 5+ years building web applications", yearsHint: true },
  { kind: "responsibility", label: "Responsibilities", icon: ListChecks, placeholder: "e.g. Own the design system and component library", yearsHint: false },
  { kind: "education", label: "Education", icon: GraduationCap, placeholder: "e.g. BSc in Computer Science or equivalent", yearsHint: false },
  { kind: "certification", label: "Certifications", icon: Award, placeholder: "e.g. AWS Certified Solutions Architect", yearsHint: false },
];

const yearsStr = z
  .string()
  .trim()
  .refine((v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 40), "0–40");

const formSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  company: z.string().trim().max(200),
  seniority: z.string().max(40),
  minYears: yearsStr,
  requirements: z
    .array(
      z.object({
        kind: z.enum(["skill", "experience", "education", "certification", "responsibility"]),
        importance: z.enum(["required", "preferred"]),
        text: z.string().trim().min(1, "Can't be empty").max(500, "500 characters max"),
        minYears: yearsStr,
      }),
    )
    .max(80, "80 requirements max"),
});
type FormValues = z.infer<typeof formSchema>;

export interface EditableJob {
  title: string;
  company: string | null;
  seniority: string | null;
  minYears: number | null;
  requirements: { kind: Kind; importance: Importance; text: string; minYears: number | null }[];
}

const toNum = (s: string) => (s.trim() === "" ? null : Number(s));

function toForm(j: EditableJob): FormValues {
  return {
    title: j.title,
    company: j.company ?? "",
    seniority: j.seniority && j.seniority !== "unknown" ? j.seniority : "",
    minYears: j.minYears == null ? "" : String(j.minYears),
    requirements: j.requirements.map((r) => ({ kind: r.kind, importance: r.importance, text: r.text, minYears: r.minYears == null ? "" : String(r.minYears) })),
  };
}

export function RequirementsEditor({ jobId, job }: { jobId: string; job: EditableJob }) {
  const router = useRouter();
  const { setDirty } = useJobEditor();
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: toForm(job), mode: "onSubmit" });
  const { register, control, handleSubmit, setError, reset, setValue, watch, formState } = form;
  const { errors, isDirty } = formState;
  const { fields, append, remove } = useFieldArray({ control, name: "requirements" });
  const reqs = watch("requirements");
  const { run, pending } = useAction(updateJobAction, { success: "Requirements saved" });

  React.useEffect(() => setDirty(isDirty), [isDirty, setDirty]);
  React.useEffect(() => () => setDirty(false), [setDirty]);

  const onSubmit = handleSubmit(async (v) => {
    const payload = {
      title: v.title,
      company: v.company.trim() || null,
      seniority: v.seniority || null,
      minYears: toNum(v.minYears),
      requirements: v.requirements.map((r) => ({
        kind: r.kind,
        importance: r.importance,
        text: r.text.trim(),
        skill: r.kind === "skill" ? r.text.trim() : null,
        minYears: toNum(r.minYears),
      })),
    };
    const res = await run(jobId, payload);
    if (res.ok) {
      reset(v);
      router.refresh();
    } else if (res.error.fieldErrors) {
      for (const [path, msgs] of Object.entries(res.error.fieldErrors)) {
        const p = path.replace(/\.skill$/, ".text");
        try {
          setError(p as FieldPath<FormValues>, { message: msgs[0] });
        } catch {
          /* unknown path: the toast already explains it */
        }
      }
    }
  });

  const counts = { required: reqs.filter((r) => r.importance === "required").length, preferred: reqs.filter((r) => r.importance === "preferred").length };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Job details</CardTitle>
            <CardDescription>Used for labelling and for experience matching.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="job-title" required error={errors.title?.message}>
            <Input id="job-title" aria-invalid={!!errors.title} {...register("title")} />
          </Field>
          <Field label="Company" htmlFor="job-company" error={errors.company?.message}>
            <Input id="job-company" placeholder="Not specified" aria-invalid={!!errors.company} {...register("company")} />
          </Field>
          <Field label="Seniority" htmlFor="job-seniority">
            <NativeSelect id="job-seniority" {...register("seniority")}>
              {SENIORITY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Minimum years of experience" htmlFor="job-minyears" error={errors.minYears?.message} hint="Leave empty if the JD doesn't say">
            <Input id="job-minyears" type="number" inputMode="decimal" min={0} max={40} step={0.5} className="tabular-nums" aria-invalid={!!errors.minYears} {...register("minYears")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Requirements</CardTitle>
            <CardDescription>
              <span className="tabular-nums">{counts.required}</span> required · <span className="tabular-nums">{counts.preferred}</span> preferred. Required items count twice as much as preferred ones in the match score.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-7">
          {errors.requirements?.root?.message && <p role="alert" className="text-sm text-danger">{errors.requirements.root.message}</p>}
          {GROUPS.map((g) => {
            const rows = fields.map((f, index) => ({ f, index })).filter(({ index }) => reqs[index]?.kind === g.kind);
            const Icon = g.icon;
            const headingId = `group-${g.kind}`;
            return (
              <section key={g.kind} aria-labelledby={headingId}>
                <div className="mb-2.5 flex items-center justify-between gap-3">
                  <h4 id={headingId} className="flex items-center gap-2 text-[13px] font-semibold">
                    <Icon className="size-4 text-muted-foreground" aria-hidden />
                    {g.label}
                    <Badge tone="neutral" className="tabular-nums">{rows.length}</Badge>
                  </h4>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={fields.length >= 80}
                    onClick={() => append({ kind: g.kind, importance: "required", text: "", minYears: "" })}
                  >
                    <Plus /> Add<span className="sr-only"> {g.label.toLowerCase()} requirement</span>
                  </Button>
                </div>
                {rows.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">None in this job description.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {rows.map(({ f, index }) => {
                      const imp = reqs[index]?.importance ?? "required";
                      const err = errors.requirements?.[index];
                      const textId = `req-${index}-text`; // index-based: useFieldArray ids are random and differ between SSR and client
                      return (
                        <li key={f.id} className="rounded-lg border border-border bg-surface-2/60 p-2.5 sm:p-2">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                            <div className="min-w-0 flex-1">
                              <label htmlFor={textId} className="sr-only">{g.label} requirement text</label>
                              <Input
                                id={textId}
                                placeholder={g.placeholder}
                                aria-invalid={!!err?.text}
                                aria-describedby={err?.text ? `${textId}-error` : undefined}
                                className="bg-surface"
                                {...register(`requirements.${index}.text`)}
                              />
                              {err?.text && <p id={`${textId}-error`} role="alert" className="mt-1 text-xs text-danger">{err.text.message}</p>}
                            </div>
                            <div className="flex items-center gap-2">
                              <div role="group" aria-label="Importance" className="inline-flex h-9 rounded-md border border-border bg-surface p-0.5">
                                {(["required", "preferred"] as const).map((v) => (
                                  <button
                                    key={v}
                                    type="button"
                                    aria-pressed={imp === v}
                                    onClick={() => setValue(`requirements.${index}.importance`, v, { shouldDirty: true })}
                                    className={cn(
                                      "rounded px-2.5 text-xs font-medium capitalize transition-colors",
                                      imp === v ? (v === "required" ? "bg-foreground text-background" : "bg-muted text-foreground") : "text-muted-foreground hover:text-foreground",
                                    )}
                                  >
                                    {v}
                                  </button>
                                ))}
                              </div>
                              {g.yearsHint && (
                                <div className="flex items-center gap-1">
                                  <label htmlFor={`req-${index}-years`} className="sr-only">Minimum years</label>
                                  <Input
                                    id={`req-${index}-years`}
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    max={40}
                                    step={0.5}
                                    placeholder="Yrs"
                                    title="Minimum years (optional)"
                                    aria-invalid={!!err?.minYears}
                                    className="w-[72px] bg-surface tabular-nums"
                                    {...register(`requirements.${index}.minYears`)}
                                  />
                                </div>
                              )}
                              <Button type="button" variant="ghost" size="icon" aria-label="Remove requirement" onClick={() => remove(index)} className="ml-auto sm:ml-0">
                                <Trash2 />
                              </Button>
                            </div>
                          </div>
                          {err?.minYears && <p role="alert" className="mt-1 text-xs text-danger">Years must be between 0 and 40.</p>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </CardContent>
      </Card>

      <div
        className={cn(
          "sticky bottom-4 z-20 flex flex-col gap-3 rounded-xl border border-border bg-surface/95 px-4 py-3 shadow-md backdrop-blur sm:flex-row sm:items-center sm:justify-between",
          !isDirty && "static shadow-xs",
        )}
      >
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          {isDirty ? "You have unsaved changes. Saving marks this job as edited." : "All changes saved."}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" disabled={!isDirty || pending} onClick={() => reset()}>Discard</Button>
          <Button type="submit" loading={pending} disabled={!isDirty}>Save requirements</Button>
        </div>
      </div>
    </form>
  );
}
