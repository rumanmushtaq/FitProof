"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarDays, CircleDashed, ExternalLink, Code, FolderGit2, Plus, ShieldCheck, Trophy } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { ListInput } from "@/components/ui/list-input";
import { PageHeader } from "@/components/ui/page-header";
import { TagInput } from "@/components/ui/tag-input";
import { Tooltip } from "@/components/ui/tooltip";
import { useAction } from "@/lib/hooks/use-action";
import { SKILL_CATALOG } from "@/lib/taxonomy";
import { cn, formatRange } from "@/lib/utils";
import { projectSchema } from "@/lib/validation/profile";
import { deleteProjectAction, saveProjectAction } from "@/server/actions/profile";
import { applyServerErrors, aria, firstError, toMonth } from "./form-utils";
import { BulletList, DialogFormFooter, FormError, ItemActions, SectionLabel, TechChips } from "./shared";
import { PROJECT_STATUS_LABEL, type ProjectItem, type ProjectStatus } from "./types";
import { useReorder } from "./use-reorder";

const SKILL_SUGGESTIONS = SKILL_CATALOG.map((s) => s.name);
type Values = z.input<typeof projectSchema>;

const STATUS_TONE: Record<ProjectStatus, "neutral" | "info" | "success" | "outline"> = {
  planned: "neutral",
  in_progress: "info",
  completed: "success",
  archived: "outline",
};

export function EvidenceBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <Tooltip content="Completed projects count as verified evidence: their technologies support your skills in job matching.">
      <Badge tone="success" tabIndex={0}>
        <ShieldCheck aria-hidden /> Verified evidence
      </Badge>
    </Tooltip>
  ) : (
    <Tooltip content="Only completed projects count as evidence. Mark this project as completed once it is actually finished to have its technologies counted.">
      <Badge tone="warning" tabIndex={0}>
        <CircleDashed aria-hidden /> Not counted yet
      </Badge>
    </Tooltip>
  );
}

function ExternalA({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-primary-soft-foreground hover:underline underline-offset-4">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function ProjectsManager({ items }: { items: ProjectItem[] }) {
  const [editing, setEditing] = useState<ProjectItem | "new" | null>(null);
  const { list, move, pending: reordering } = useReorder("projects", items);
  const del = useAction(deleteProjectAction, { success: "Project deleted" });
  const counted = list.filter((p) => p.verified).length;

  return (
    <>
      <PageHeader
        title="Projects"
        description="Work you built yourself. Only completed projects count as verified evidence in job matching."
        actions={
          list.length > 0 && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add project
            </Button>
          )
        }
      />

      {list.length > 0 && (
        <p className="-mt-4 mb-6 text-[13px] text-muted-foreground">
          <span className="font-medium text-foreground">{counted}</span> of {list.length} project{list.length === 1 ? "" : "s"} counted as evidence.
        </p>
      )}

      {list.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No projects yet"
          description="Side projects, open source and freelance builds show skills your job history doesn't. Completed projects count as verified evidence."
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add your first project
            </Button>
          }
        />
      ) : (
        <ol className="flex flex-col gap-4">
          {list.map((p, i) => {
            const range = formatRange(p.startDate, p.endDate);
            return (
              <li key={p.id}>
                <Card className="p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold leading-tight">{p.title}</h2>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Badge tone={STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                        <EvidenceBadge verified={p.verified} />
                        {range && (
                          <span className="ml-1 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
                            <CalendarDays className="size-3.5" aria-hidden />
                            {range}
                          </span>
                        )}
                      </div>
                    </div>
                    <ItemActions
                      label={p.title}
                      index={i}
                      count={list.length}
                      onMove={(d) => move(i, d)}
                      reordering={reordering}
                      onEdit={() => setEditing(p)}
                      onDelete={() => del.run(p.id)}
                      deleteTitle="Delete this project?"
                      deleteDescription={`"${p.title}" and its linked technologies will be removed from your profile and future match scores.`}
                    />
                  </div>

                  {p.description && <p className="mt-3 text-sm leading-relaxed text-foreground/90">{p.description}</p>}

                  {(p.problem || p.architecture) && (
                    <dl className="mt-4 grid gap-4 md:grid-cols-2">
                      {p.problem && (
                        <div>
                          <dt><SectionLabel>Problem</SectionLabel></dt>
                          <dd className="mt-1.5 text-sm leading-relaxed text-foreground/90">{p.problem}</dd>
                        </div>
                      )}
                      {p.architecture && (
                        <div>
                          <dt><SectionLabel>Architecture</SectionLabel></dt>
                          <dd className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{p.architecture}</dd>
                        </div>
                      )}
                    </dl>
                  )}

                  {(p.responsibilities.length > 0 || p.features.length > 0 || p.outcomes.length > 0) && (
                    <div className={cn("mt-4 grid gap-4 border-t border-border pt-4", ["", "", "md:grid-cols-2", "md:grid-cols-3"][[p.responsibilities, p.features, p.outcomes].filter((l) => l.length > 0).length])}>
                      {p.responsibilities.length > 0 && (
                        <div className="flex flex-col gap-2">
                          <SectionLabel>Responsibilities</SectionLabel>
                          <BulletList items={p.responsibilities} />
                        </div>
                      )}
                      {p.features.length > 0 && (
                        <div className="flex flex-col gap-2">
                          <SectionLabel>Features</SectionLabel>
                          <BulletList items={p.features} />
                        </div>
                      )}
                      {p.outcomes.length > 0 && (
                        <div className="flex flex-col gap-2">
                          <SectionLabel>Outcomes</SectionLabel>
                          <BulletList items={p.outcomes} icon={Trophy} />
                        </div>
                      )}
                    </div>
                  )}

                  {(p.skills.length > 0 || p.githubUrl || p.liveUrl) && (
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <TechChips items={p.skills} />
                      {(p.githubUrl || p.liveUrl) && (
                        <div className="flex shrink-0 gap-4">
                          {p.githubUrl && <ExternalA href={p.githubUrl}><Code className="size-3.5" aria-hidden /> Code</ExternalA>}
                          {p.liveUrl && <ExternalA href={p.liveUrl}><ExternalLink className="size-3.5" aria-hidden /> Live</ExternalA>}
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ol>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <DialogContent size="lg" title={editing === "new" ? "Add project" : "Edit project"} description="Describe what you actually built. Generated resumes never add facts that aren't here.">
            <ProjectForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function ProjectForm({ item, onDone }: { item: ProjectItem | null; onDone: () => void }) {
  const form = useForm<Values, unknown, z.output<typeof projectSchema>>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      title: item?.title ?? "",
      description: item?.description ?? "",
      problem: item?.problem ?? "",
      architecture: item?.architecture ?? "",
      responsibilities: item?.responsibilities ?? [],
      features: item?.features ?? [],
      outcomes: item?.outcomes ?? [],
      githubUrl: item?.githubUrl ?? "",
      liveUrl: item?.liveUrl ?? "",
      status: item?.status ?? "completed",
      startDate: toMonth(item?.startDate),
      endDate: toMonth(item?.endDate),
      skills: item?.skills ?? [],
    },
  });
  const { register, control, handleSubmit, setError, formState: { errors } } = form;
  const status = useWatch({ control, name: "status" });
  const save = useAction(saveProjectAction, { success: item ? "Project updated" : "Project added" });

  const onSubmit = handleSubmit(async (data) => {
    const res = await save.run(data, item?.id);
    if (res.ok) onDone();
    else applyServerErrors(setError, res.error);
  });
  const e = (k: keyof Values) => firstError(errors[k]);
  const onlyRootError = errors.root?.server && Object.keys(errors).length === 1;

  return (
    <form onSubmit={onSubmit} noValidate>
      <FormError message={onlyRootError ? errors.root?.server?.message : undefined} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project title" htmlFor="prj-title" required error={e("title")} className="sm:col-span-2">
          <Input {...aria("prj-title", e("title"))} autoFocus placeholder="e.g. Open-source rate limiter for Node.js" {...register("title")} />
        </Field>
        <Field label="Short description" htmlFor="prj-desc" error={e("description")} className="sm:col-span-2">
          <Textarea {...aria("prj-desc", e("description"))} rows={3} placeholder="One or two sentences: what it is and who it's for." {...register("description")} />
        </Field>

        <Field label="Status" htmlFor="prj-status" error={e("status")} hint={status === "completed" ? "Counts as verified evidence." : "Not counted as evidence until completed."}>
          <NativeSelect {...aria("prj-status", e("status"), true)} {...register("status")}>
            {(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((k) => (
              <option key={k} value={k}>{PROJECT_STATUS_LABEL[k]}</option>
            ))}
          </NativeSelect>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start" htmlFor="prj-start" error={e("startDate")}>
            <Input {...aria("prj-start", e("startDate"))} type="month" placeholder="YYYY-MM" {...register("startDate")} />
          </Field>
          <Field label="End" htmlFor="prj-end" error={e("endDate")}>
            <Input {...aria("prj-end", e("endDate"))} type="month" placeholder="YYYY-MM" {...register("endDate")} />
          </Field>
        </div>

        {status !== "completed" && (
          <Alert tone="info" className="sm:col-span-2">
            Planned and in-progress projects stay on your profile but don&apos;t count toward skill evidence or appear on resumes as finished work.
          </Alert>
        )}

        <Field label="Problem" htmlFor="prj-problem" error={e("problem")} hint="What problem did it solve?" className="sm:col-span-2">
          <Textarea {...aria("prj-problem", e("problem"), true)} rows={2} {...register("problem")} />
        </Field>
        <Field label="Architecture" htmlFor="prj-arch" error={e("architecture")} hint="Key components, data flow and design decisions." className="sm:col-span-2">
          <Textarea {...aria("prj-arch", e("architecture"), true)} rows={3} {...register("architecture")} />
        </Field>
        <Field label="Your responsibilities" htmlFor="prj-resp" error={e("responsibilities")} className="sm:col-span-2">
          <Controller control={control} name="responsibilities" render={({ field }) => (
            <ListInput id="prj-resp" value={field.value ?? []} onChange={field.onChange} addLabel="Add responsibility" placeholder="e.g. Designed the token-bucket algorithm" />
          )} />
        </Field>
        <Field label="Features" htmlFor="prj-feat" error={e("features")} className="sm:col-span-2">
          <Controller control={control} name="features" render={({ field }) => (
            <ListInput id="prj-feat" value={field.value ?? []} onChange={field.onChange} addLabel="Add feature" placeholder="e.g. Redis-backed distributed counters" />
          )} />
        </Field>
        <Field label="Outcomes" htmlFor="prj-out" error={e("outcomes")} hint="Only real, measured results (users, stars, latency, revenue). Leave empty if you have none." className="sm:col-span-2">
          <Controller control={control} name="outcomes" render={({ field }) => (
            <ListInput id="prj-out" value={field.value ?? []} onChange={field.onChange} addLabel="Add outcome" placeholder="e.g. 1.2k weekly npm downloads" />
          )} />
        </Field>
        <Field label="Technologies" htmlFor="prj-tech" error={e("skills")} hint="Skills you actually used in this project." className="sm:col-span-2">
          <Controller control={control} name="skills" render={({ field }) => (
            <TagInput id="prj-tech" value={field.value ?? []} onChange={field.onChange} suggestions={SKILL_SUGGESTIONS} placeholder="e.g. Node.js, Redis" invalid={!!e("skills")} />
          )} />
        </Field>
        <Field label="GitHub URL" htmlFor="prj-gh" error={e("githubUrl")}>
          <Input {...aria("prj-gh", e("githubUrl"))} type="url" inputMode="url" placeholder="https://github.com/…" {...register("githubUrl")} />
        </Field>
        <Field label="Live URL" htmlFor="prj-live" error={e("liveUrl")}>
          <Input {...aria("prj-live", e("liveUrl"))} type="url" inputMode="url" placeholder="https://…" {...register("liveUrl")} />
        </Field>
      </div>
      <DialogFormFooter pending={save.pending} onCancel={onDone} submitLabel={item ? "Save changes" : "Add project"} />
    </form>
  );
}
