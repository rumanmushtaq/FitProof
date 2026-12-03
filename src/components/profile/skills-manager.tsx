"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Briefcase, FolderGit2, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Tooltip } from "@/components/ui/tooltip";
import { useAction } from "@/lib/hooks/use-action";
import { SKILL_CATALOG, canonicalSlug, lookupSkill } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { userSkillSchema } from "@/lib/validation/profile";
import { deleteSkillAction, upsertSkillAction } from "@/server/actions/profile";
import { applyServerErrors, aria, firstError } from "./form-utils";
import { ProficiencyInput, ProficiencyMeter } from "./proficiency";
import { FormError } from "./shared";
import { SKILL_CATEGORY_LABEL, SKILL_CATEGORY_ORDER, type SkillCategory, type SkillItem } from "./types";

type Values = z.input<typeof userSkillSchema>;
type Output = z.output<typeof userSkillSchema>;

const yearsValue = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function SkillsManager({ items }: { items: SkillItem[] }) {
  const slugs = useMemo(() => new Set(items.map((s) => s.slug)), [items]);
  const groups = useMemo(() => {
    const m = new Map<SkillCategory, SkillItem[]>();
    for (const s of items) m.set(s.category, [...(m.get(s.category) ?? []), s]);
    return SKILL_CATEGORY_ORDER.filter((c) => m.has(c)).map((c) => ({ category: c, skills: m.get(c)! }));
  }, [items]);
  const evidenced = items.filter((s) => s.evidence.roles.length || s.evidence.projects.length).length;

  return (
    <>
      <PageHeader
        title="Skills"
        description="What you can do, and how well. Skills backed by a role or a completed project score higher in job matching than skills that are only listed."
      />

      <div className="flex flex-col gap-6">
        <AddSkillCard existing={slugs} />

        {items.length > 0 && (
          <dl className="grid grid-cols-3 gap-3">
            <Stat label="Skills" value={items.length} />
            <Stat label="Backed by evidence" value={evidenced} tone="success" />
            <Stat label="Listed only" value={items.length - evidenced} tone={items.length - evidenced ? "warning" : undefined} />
          </dl>
        )}

        {items.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No skills yet"
            description="Start with the 5–10 skills you use most. Then link them to roles and projects so they count as evidence."
            action={
              <Button onClick={() => document.getElementById("skill-name")?.focus()}>
                <Plus /> Add your first skill
              </Button>
            }
          />
        ) : (
          groups.map((g) => (
            <Card key={g.category}>
              <CardHeader className="pb-1">
                <CardTitle>
                  {SKILL_CATEGORY_LABEL[g.category]} <span className="ml-1 font-normal text-muted-foreground">{g.skills.length}</span>
                </CardTitle>
              </CardHeader>
              <ul className="divide-y divide-border px-5 pb-2">
                {g.skills.map((s) => (
                  <SkillRow key={s.id} skill={s} />
                ))}
              </ul>
            </Card>
          ))
        )}
      </div>
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "success" | "warning" }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3 shadow-xs">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-1 text-xl font-semibold tabular-nums tracking-tight", tone === "success" && "text-success", tone === "warning" && "text-warning-ink")}>{value}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ add */

function AddSkillCard({ existing }: { existing: Set<string> }) {
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(userSkillSchema),
    defaultValues: { name: "", category: undefined, proficiency: 3, years: null },
  });
  const { register, control, handleSubmit, setValue, setError, reset, setFocus, formState: { errors } } = form;
  const name = useWatch({ control, name: "name" });
  const catalogHit = name ? lookupSkill(name) : null;
  const alreadyListed = !!name?.trim() && existing.has(canonicalSlug(name));
  const save = useAction(upsertSkillAction, { success: alreadyListed ? "Skill updated" : "Skill added" });

  const onSubmit = handleSubmit(async (data) => {
    const res = await save.run(data);
    if (res.ok) {
      reset({ name: "", category: undefined, proficiency: data.proficiency, years: null });
      setFocus("name");
    } else applyServerErrors(setError, res.error);
  });
  const e = (k: keyof Values) => firstError(errors[k]);
  const nameHint = alreadyListed
    ? "Already in your list. Saving updates its proficiency and years."
    : catalogHit
      ? `Recognised as ${catalogHit.name}. Category set automatically.`
      : "Pick from suggestions or type your own.";

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Add a skill</CardTitle>
          <CardDescription>Be honest about proficiency; generated resumes and interview prep rely on it.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate>
          <FormError message={errors.root?.server && Object.keys(errors).length === 1 ? errors.root.server.message : undefined} />
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto_96px_auto] xl:items-start">
            <Field label="Skill" htmlFor="skill-name" required error={e("name")} hint={nameHint}>
              <Input
                {...aria("skill-name", e("name"), true)}
                list="skill-catalog"
                autoComplete="off"
                placeholder="e.g. TypeScript"
                {...register("name", {
                  onChange: (ev: React.ChangeEvent<HTMLInputElement>) => {
                    const hit = lookupSkill(ev.target.value);
                    if (hit) setValue("category", hit.category);
                  },
                })}
              />
              <datalist id="skill-catalog">
                {SKILL_CATALOG.map((s) => (
                  <option key={s.slug} value={s.name} />
                ))}
              </datalist>
            </Field>
            <Field label="Category" htmlFor="skill-category" error={e("category")}>
              <NativeSelect {...aria("skill-category", e("category"))} {...register("category", { setValueAs: (v: unknown) => (v ? v : undefined) })}>
                <option value="">Other / auto-detect</option>
                {SKILL_CATEGORY_ORDER.filter((c) => c !== "other").map((c) => (
                  <option key={c} value={c}>{SKILL_CATEGORY_LABEL[c]}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Proficiency" htmlFor="skill-prof" error={e("proficiency")}>
              <Controller
                control={control}
                name="proficiency"
                render={({ field }) => <ProficiencyInput id="skill-prof" name="add-proficiency" value={Number(field.value)} onChange={field.onChange} invalid={!!e("proficiency")} />}
              />
            </Field>
            <Field label="Years" htmlFor="skill-years" error={e("years")}>
              <Input {...aria("skill-years", e("years"))} type="number" min={0} max={50} step={0.5} inputMode="decimal" placeholder="—" {...register("years", { setValueAs: yearsValue })} />
            </Field>
            <div className="flex xl:pt-[22px]">
              <Button type="submit" loading={save.pending} className="w-full lg:w-auto">
                {alreadyListed ? <Pencil /> : <Plus />} {alreadyListed ? "Update" : "Add skill"}
              </Button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ row */

function EvidenceBadges({ skill }: { skill: SkillItem }) {
  const { roles, projects, unverifiedProjects } = skill.evidence;
  if (!roles.length && !projects.length) {
    return (
      <Tooltip
        content={
          <>
            Listed-only skills score lower in job matching (half credit). Add {skill.name} to a role&apos;s or a completed project&apos;s technologies to count it as demonstrated.
            {unverifiedProjects.length > 0 && ` It appears in ${plural(unverifiedProjects.length, "unfinished project")}, which won't count until completed.`}
          </>
        }
      >
        <Badge tone="warning" tabIndex={0}>
          <AlertTriangle aria-hidden /> No evidence yet
        </Badge>
      </Tooltip>
    );
  }
  return (
    <>
      {roles.length > 0 && (
        <Tooltip content={<>Employment evidence: {roles.join("; ")}</>}>
          <Badge tone="success" tabIndex={0}>
            <Briefcase aria-hidden /> Used in {plural(roles.length, "role")}
          </Badge>
        </Tooltip>
      )}
      {projects.length > 0 && (
        <Tooltip content={<>Completed projects: {projects.join("; ")}</>}>
          <Badge tone="info" tabIndex={0}>
            <FolderGit2 aria-hidden /> In {plural(projects.length, "project")}
          </Badge>
        </Tooltip>
      )}
    </>
  );
}

function SkillRow({ skill }: { skill: SkillItem }) {
  const [editing, setEditing] = useState(false);
  const del = useAction(deleteSkillAction, { success: `${skill.name} removed` });

  return (
    <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{skill.name}</span>
        <EvidenceBadges skill={skill} />
      </div>
      {editing ? (
        <SkillEditForm skill={skill} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex shrink-0 items-center gap-4">
          <ProficiencyMeter value={skill.proficiency} />
          <span className="w-12 text-right text-[13px] tabular-nums text-muted-foreground">{skill.years != null ? `${skill.years} yr${skill.years === 1 ? "" : "s"}` : "—"}</span>
          <div className="flex gap-0.5">
            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${skill.name}`} title="Edit" onClick={() => setEditing(true)}>
              <Pencil />
            </Button>
            <ConfirmDialog
              title={`Remove ${skill.name}?`}
              description="It will be removed from your skills list. Technologies linked to your roles and projects are not affected."
              confirmLabel="Remove"
              onConfirm={() => del.run(skill.id)}
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${skill.name}`} title="Remove" className="hover:bg-danger-soft hover:text-danger">
                  <Trash2 />
                </Button>
              }
            />
          </div>
        </div>
      )}
    </li>
  );
}

function SkillEditForm({ skill, onDone }: { skill: SkillItem; onDone: () => void }) {
  const { register, control, handleSubmit, setError, formState: { errors } } = useForm<Values, unknown, Output>({
    resolver: zodResolver(userSkillSchema),
    defaultValues: { name: skill.name, proficiency: skill.proficiency, years: skill.years },
  });
  const save = useAction(upsertSkillAction, { success: `${skill.name} updated` });
  const onSubmit = handleSubmit(async (data) => {
    const res = await save.run(data);
    if (res.ok) onDone();
    else applyServerErrors(setError, res.error);
  });
  const yearsErr = firstError(errors.years);
  const id = `skill-${skill.id}`;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-wrap items-start gap-3"
      onKeyDown={(ev) => ev.key === "Escape" && (ev.stopPropagation(), onDone())}
      aria-label={`Edit ${skill.name}`}
    >
      <Controller
        control={control}
        name="proficiency"
        render={({ field }) => <ProficiencyInput id={`${id}-prof`} name={`${id}-prof`} value={Number(field.value)} onChange={field.onChange} />}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-years`} className="sr-only">Years of experience with {skill.name}</label>
        <Input
          {...aria(`${id}-years`, yearsErr)}
          type="number"
          min={0}
          max={50}
          step={0.5}
          inputMode="decimal"
          placeholder="Years"
          className="w-20"
          {...register("years", { setValueAs: yearsValue })}
        />
        {yearsErr && <p id={`${id}-years-error`} role="alert" className="text-xs text-danger">{yearsErr}</p>}
      </div>
      <div className="flex gap-1.5">
        <Button type="submit" size="sm" loading={save.pending}>Save</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
