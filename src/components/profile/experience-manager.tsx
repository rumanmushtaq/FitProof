"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Briefcase, CalendarDays, MapPin, Plus, Trophy } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { ListInput } from "@/components/ui/list-input";
import { PageHeader } from "@/components/ui/page-header";
import { TagInput } from "@/components/ui/tag-input";
import { useAction } from "@/lib/hooks/use-action";
import { SKILL_CATALOG } from "@/lib/taxonomy";
import { formatRange } from "@/lib/utils";
import { experienceSchema } from "@/lib/validation/profile";
import { deleteExperienceAction, saveExperienceAction } from "@/server/actions/profile";
import { applyServerErrors, aria, firstError, toMonth } from "./form-utils";
import { BulletList, DialogFormFooter, FormError, ItemActions, SectionLabel, TechChips } from "./shared";
import { EMPLOYMENT_TYPE_LABEL, type EmploymentType, type ExperienceItem } from "./types";
import { useReorder } from "./use-reorder";

const SKILL_SUGGESTIONS = SKILL_CATALOG.map((s) => s.name);
type Values = z.input<typeof experienceSchema>;

export function ExperienceManager({ items }: { items: ExperienceItem[] }) {
  const [editing, setEditing] = useState<ExperienceItem | "new" | null>(null);
  const { list, move, pending: reordering } = useReorder("experiences", items);
  const del = useAction(deleteExperienceAction, { success: "Role deleted" });

  return (
    <>
      <PageHeader
        title="Experience"
        description="Your roles, most recent first. Technologies linked to a role count as employment evidence, the strongest signal in job matching."
        actions={
          list.length > 0 && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add role
            </Button>
          )
        }
      />

      {list.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No roles yet"
          description="Add your work history. Technologies you link to a role are the strongest evidence in job matching."
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add your first role
            </Button>
          }
        />
      ) : (
        <ol className="flex flex-col gap-4">
          {list.map((x, i) => (
            <li key={x.id}>
              <Card className="p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold leading-tight">
                      {x.title}
                      {!x.endDate && <Badge tone="success">Current</Badge>}
                    </h2>
                    <p className="mt-1 text-sm text-foreground/80">
                      {x.company} <span className="text-muted-foreground">· {EMPLOYMENT_TYPE_LABEL[x.employmentType]}</span>
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" aria-hidden />{formatRange(x.startDate, x.endDate)}</span>
                      {x.location && <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" aria-hidden />{x.location}</span>}
                    </p>
                  </div>
                  <ItemActions
                    label={`${x.title} at ${x.company}`}
                    index={i}
                    count={list.length}
                    onMove={(d) => move(i, d)}
                    reordering={reordering}
                    onEdit={() => setEditing(x)}
                    onDelete={() => del.run(x.id)}
                    deleteTitle="Delete this role?"
                    deleteDescription={`"${x.title} at ${x.company}" and its linked technologies will be removed from your profile and future match scores.`}
                  />
                </div>

                {(x.responsibilities.length > 0 || x.achievements.length > 0) && (
                  <div className="mt-4 grid gap-4 border-t border-border pt-4 md:grid-cols-2">
                    {x.responsibilities.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <SectionLabel>Responsibilities</SectionLabel>
                        <BulletList items={x.responsibilities} />
                      </div>
                    )}
                    {x.achievements.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <SectionLabel>Achievements</SectionLabel>
                        <BulletList items={x.achievements} icon={Trophy} />
                      </div>
                    )}
                  </div>
                )}
                {x.skills.length > 0 && (
                  <div className="mt-4">
                    <TechChips items={x.skills} />
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ol>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <DialogContent size="lg" title={editing === "new" ? "Add role" : "Edit role"} description="Only include facts you can stand behind in an interview.">
            <ExperienceForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function ExperienceForm({ item, onDone }: { item: ExperienceItem | null; onDone: () => void }) {
  const [current, setCurrent] = useState(item ? item.endDate === null : false);
  const form = useForm<Values, unknown, z.output<typeof experienceSchema>>({
    resolver: zodResolver(experienceSchema),
    defaultValues: {
      company: item?.company ?? "",
      title: item?.title ?? "",
      employmentType: item?.employmentType ?? "full_time",
      location: item?.location ?? "",
      startDate: toMonth(item?.startDate),
      endDate: toMonth(item?.endDate),
      responsibilities: item?.responsibilities ?? [],
      achievements: item?.achievements ?? [],
      skills: item?.skills ?? [],
    },
  });
  const { register, control, handleSubmit, setValue, setError, formState: { errors } } = form;
  const save = useAction(saveExperienceAction, { success: item ? "Role updated" : "Role added" });

  const onSubmit = handleSubmit(async (data) => {
    // A null end date means "Present", so require an explicit choice.
    if (!current && !data.endDate) {
      setError("endDate", { type: "validate", message: "Enter an end date or tick “I currently work here”" }, { shouldFocus: true });
      return;
    }
    const res = await save.run({ ...data, endDate: current ? null : data.endDate }, item?.id);
    if (res.ok) onDone();
    else applyServerErrors(setError, res.error);
  });
  const e = (k: keyof Values) => firstError(errors[k]);
  const onlyRootError = errors.root?.server && Object.keys(errors).length === 1;

  return (
    <form onSubmit={onSubmit} noValidate>
      <FormError message={onlyRootError ? errors.root?.server?.message : undefined} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Job title" htmlFor="exp-title" required error={e("title")}>
          <Input {...aria("exp-title", e("title"))} autoFocus placeholder="e.g. Senior Software Engineer" {...register("title")} />
        </Field>
        <Field label="Company" htmlFor="exp-company" required error={e("company")}>
          <Input {...aria("exp-company", e("company"))} placeholder="e.g. Acme Inc." {...register("company")} />
        </Field>
        <Field label="Employment type" htmlFor="exp-type" error={e("employmentType")}>
          <NativeSelect {...aria("exp-type", e("employmentType"))} {...register("employmentType")}>
            {(Object.keys(EMPLOYMENT_TYPE_LABEL) as EmploymentType[]).map((k) => (
              <option key={k} value={k}>{EMPLOYMENT_TYPE_LABEL[k]}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Location" htmlFor="exp-location" error={e("location")}>
          <Input {...aria("exp-location", e("location"))} placeholder="e.g. Remote · London, UK" {...register("location")} />
        </Field>
        <Field label="Start date" htmlFor="exp-start" required error={e("startDate")}>
          <Input {...aria("exp-start", e("startDate"))} type="month" placeholder="YYYY-MM" {...register("startDate")} />
        </Field>
        <div className="flex flex-col gap-1.5">
          <Field label="End date" htmlFor="exp-end" error={current ? undefined : e("endDate")}>
            <Input {...aria("exp-end", current ? undefined : e("endDate"))} type="month" placeholder="YYYY-MM" disabled={current} {...register("endDate")} />
          </Field>
          <label className="mt-0.5 inline-flex w-fit cursor-pointer items-center gap-2 text-[13px] text-foreground/90">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={current}
              onChange={(ev) => {
                setCurrent(ev.target.checked);
                if (ev.target.checked) setValue("endDate", "", { shouldDirty: true, shouldValidate: true });
              }}
            />
            I currently work here
          </label>
        </div>

        <Field label="Responsibilities" htmlFor="exp-resp" error={e("responsibilities")} hint="What you owned day to day." className="sm:col-span-2">
          <Controller control={control} name="responsibilities" render={({ field }) => (
            <ListInput id="exp-resp" value={field.value ?? []} onChange={field.onChange} addLabel="Add responsibility" placeholder="e.g. Owned the billing service end to end" />
          )} />
        </Field>
        <Field label="Achievements" htmlFor="exp-ach" error={e("achievements")} hint="Use real, measurable results only." className="sm:col-span-2">
          <Controller control={control} name="achievements" render={({ field }) => (
            <ListInput id="exp-ach" value={field.value ?? []} onChange={field.onChange} addLabel="Add achievement" placeholder="e.g. Cut p95 checkout latency from 900 ms to 250 ms" />
          )} />
        </Field>
        <Field label="Technologies" htmlFor="exp-tech" error={e("skills")} hint="Skills you actually used in this role. They become employment evidence for matching." className="sm:col-span-2">
          <Controller control={control} name="skills" render={({ field }) => (
            <TagInput id="exp-tech" value={field.value ?? []} onChange={field.onChange} suggestions={SKILL_SUGGESTIONS} placeholder="e.g. TypeScript, PostgreSQL" invalid={!!e("skills")} />
          )} />
        </Field>
      </div>
      <DialogFormFooter pending={save.pending} onCancel={onDone} submitLabel={item ? "Save changes" : "Add role"} />
    </form>
  );
}
