"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarDays, GraduationCap, Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { useAction } from "@/lib/hooks/use-action";
import { fmtYearRange } from "@/lib/resume/text";
import { educationSchema } from "@/lib/validation/profile";
import { deleteEducationAction, saveEducationAction } from "@/server/actions/profile";
import { applyServerErrors, aria, firstError, toMonth } from "./form-utils";
import { DialogFormFooter, FormError, ItemActions } from "./shared";
import type { EducationItem } from "./types";
import { useReorder } from "./use-reorder";

type Values = z.input<typeof educationSchema>;

/** Education end dates may be in the future (expected graduation), so no "Present". */
// Years only, same as on generated resumes: month precision is rarely known for education.
const eduRange = (s: string | null, e: string | null) => fmtYearRange(s ?? "", e ?? "");

export function EducationManager({ items }: { items: EducationItem[] }) {
  const [editing, setEditing] = useState<EducationItem | "new" | null>(null);
  const { list, move, pending: reordering } = useReorder("education", items);
  const del = useAction(deleteEducationAction, { success: "Education entry deleted" });

  return (
    <>
      <PageHeader
        title="Education"
        description="Degrees and formal programs. Used to satisfy education requirements in job descriptions."
        actions={
          list.length > 0 && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add education
            </Button>
          )
        }
      />

      {list.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No education added"
          description="Many job descriptions list a degree or field of study. Add yours so matching can account for it."
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add education
            </Button>
          }
        />
      ) : (
        <ol className="grid items-start gap-3 xl:grid-cols-2">
          {list.map((x, i) => {
            const range = eduRange(x.startDate, x.endDate);
            return (
              <li key={x.id}>
                <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 gap-4">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-muted-foreground">
                      <GraduationCap className="size-5" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold leading-tight">
                        {x.degree}
                        {x.field && <span className="font-normal text-muted-foreground"> · {x.field}</span>}
                      </h2>
                      <p className="mt-1 text-sm text-foreground/80">{x.institution}</p>
                      {(range || x.grade) && (
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                          {range && <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" aria-hidden />{range}</span>}
                          {x.grade && <span>Grade: <span className="text-foreground/80">{x.grade}</span></span>}
                        </p>
                      )}
                    </div>
                  </div>
                  <ItemActions
                    label={`${x.degree} at ${x.institution}`}
                    index={i}
                    count={list.length}
                    onMove={(d) => move(i, d)}
                    reordering={reordering}
                    onEdit={() => setEditing(x)}
                    onDelete={() => del.run(x.id)}
                    deleteTitle="Delete this education entry?"
                    deleteDescription={`"${x.degree}, ${x.institution}" will be removed from your profile.`}
                  />
                </Card>
              </li>
            );
          })}
        </ol>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <DialogContent title={editing === "new" ? "Add education" : "Edit education"}>
            <EducationForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function EducationForm({ item, onDone }: { item: EducationItem | null; onDone: () => void }) {
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values, unknown, z.output<typeof educationSchema>>({
    resolver: zodResolver(educationSchema),
    defaultValues: {
      institution: item?.institution ?? "",
      degree: item?.degree ?? "",
      field: item?.field ?? "",
      startDate: toMonth(item?.startDate),
      endDate: toMonth(item?.endDate),
      grade: item?.grade ?? "",
    },
  });
  const save = useAction(saveEducationAction, { success: item ? "Education updated" : "Education added" });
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
        <Field label="Institution" htmlFor="edu-inst" required error={e("institution")} className="sm:col-span-2">
          <Input {...aria("edu-inst", e("institution"))} autoFocus placeholder="e.g. University of Toronto" {...register("institution")} />
        </Field>
        <Field label="Degree" htmlFor="edu-degree" required error={e("degree")}>
          <Input {...aria("edu-degree", e("degree"))} placeholder="e.g. BSc" {...register("degree")} />
        </Field>
        <Field label="Field of study" htmlFor="edu-field" error={e("field")}>
          <Input {...aria("edu-field", e("field"))} placeholder="e.g. Computer Science" {...register("field")} />
        </Field>
        <Field label="Start" htmlFor="edu-start" error={e("startDate")}>
          <Input {...aria("edu-start", e("startDate"))} type="month" placeholder="YYYY-MM" {...register("startDate")} />
        </Field>
        <Field label="End (or expected)" htmlFor="edu-end" error={e("endDate")}>
          <Input {...aria("edu-end", e("endDate"))} type="month" placeholder="YYYY-MM" {...register("endDate")} />
        </Field>
        <Field label="Grade" htmlFor="edu-grade" error={e("grade")} hint="Optional, e.g. 3.8 GPA or First Class Honours." className="sm:col-span-2">
          <Input {...aria("edu-grade", e("grade"), true)} {...register("grade")} />
        </Field>
      </div>
      <DialogFormFooter pending={save.pending} onCancel={onDone} submitLabel={item ? "Save changes" : "Add education"} />
    </form>
  );
}
