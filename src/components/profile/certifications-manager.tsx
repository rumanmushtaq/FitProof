"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Award, ExternalLink, Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { useAction } from "@/lib/hooks/use-action";
import { cn, formatDate } from "@/lib/utils";
import { certificationSchema } from "@/lib/validation/profile";
import { deleteCertificationAction, saveCertificationAction } from "@/server/actions/profile";
import { applyServerErrors, aria, firstError, toMonth } from "./form-utils";
import { DialogFormFooter, FormError, ItemActions } from "./shared";
import type { CertificationItem } from "./types";
import { useReorder } from "./use-reorder";

type Values = z.input<typeof certificationSchema>;

export function CertificationsManager({ items }: { items: CertificationItem[] }) {
  const [editing, setEditing] = useState<CertificationItem | "new" | null>(null);
  const { list, move, pending: reordering } = useReorder("certifications", items);
  const del = useAction(deleteCertificationAction, { success: "Certification deleted" });

  return (
    <>
      <PageHeader
        title="Certifications"
        description="Professional certificates and licences. Expired certifications stay on your profile but are flagged."
        actions={
          list.length > 0 && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add certification
            </Button>
          )
        }
      />

      {list.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No certifications yet"
          description="Add certificates like AWS, CKA or PMP. Job descriptions that ask for them are matched against this list."
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add certification
            </Button>
          }
        />
      ) : (
        <ol className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {list.map((c, i) => (
            <li key={c.id} className="min-w-0">
              <Card className={cn("flex h-full flex-col gap-3 p-5", c.expiry === "expired" && "bg-surface-2")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-muted-foreground">
                      <Award className="size-5" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <h2 className="break-words text-[15px] font-semibold leading-tight">{c.name}</h2>
                      <p className="mt-1 text-sm text-foreground/80">{c.issuer}</p>
                    </div>
                  </div>
                  <ItemActions
                    label={c.name}
                    index={i}
                    count={list.length}
                    onMove={(d) => move(i, d)}
                    reordering={reordering}
                    onEdit={() => setEditing(c)}
                    onDelete={() => del.run(c.id)}
                    deleteTitle="Delete this certification?"
                    deleteDescription={`"${c.name}" will be removed from your profile.`}
                  />
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted-foreground">
                  {c.expiry === "expired" && <Badge tone="danger">Expired</Badge>}
                  {c.expiry === "soon" && <Badge tone="warning">Expires soon</Badge>}
                  {c.issueDate && <span>Issued {formatDate(c.issueDate)}</span>}
                  {c.expiryDate && <span>{c.expiry === "expired" ? "Expired" : "Expires"} {formatDate(c.expiryDate)}</span>}
                  {!c.expiryDate && c.issueDate && <span>No expiry</span>}
                  {c.credentialUrl && (
                    <a
                      href={c.credentialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-1.5 font-medium text-primary-soft-foreground underline-offset-4 hover:underline"
                    >
                      View credential <ExternalLink className="size-3.5" aria-hidden />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ol>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <DialogContent title={editing === "new" ? "Add certification" : "Edit certification"}>
            <CertificationForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function CertificationForm({ item, onDone }: { item: CertificationItem | null; onDone: () => void }) {
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values, unknown, z.output<typeof certificationSchema>>({
    resolver: zodResolver(certificationSchema),
    defaultValues: {
      name: item?.name ?? "",
      issuer: item?.issuer ?? "",
      issueDate: toMonth(item?.issueDate),
      expiryDate: toMonth(item?.expiryDate),
      credentialUrl: item?.credentialUrl ?? "",
    },
  });
  const save = useAction(saveCertificationAction, { success: item ? "Certification updated" : "Certification added" });
  const onSubmit = handleSubmit(async (data) => {
    if (data.issueDate && data.expiryDate && data.expiryDate < data.issueDate) {
      setError("expiryDate", { type: "validate", message: "Expiry must be after the issue date" }, { shouldFocus: true });
      return;
    }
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
        <Field label="Certificate name" htmlFor="cert-name" required error={e("name")} className="sm:col-span-2">
          <Input {...aria("cert-name", e("name"))} autoFocus placeholder="e.g. AWS Certified Solutions Architect – Associate" {...register("name")} />
        </Field>
        <Field label="Issuer" htmlFor="cert-issuer" required error={e("issuer")} className="sm:col-span-2">
          <Input {...aria("cert-issuer", e("issuer"))} placeholder="e.g. Amazon Web Services" {...register("issuer")} />
        </Field>
        <Field label="Issue date" htmlFor="cert-issued" error={e("issueDate")}>
          <Input {...aria("cert-issued", e("issueDate"))} type="month" placeholder="YYYY-MM" {...register("issueDate")} />
        </Field>
        <Field label="Expiry date" htmlFor="cert-expiry" error={e("expiryDate")} hint="Leave blank if it doesn't expire.">
          <Input {...aria("cert-expiry", e("expiryDate"), true)} type="month" placeholder="YYYY-MM" {...register("expiryDate")} />
        </Field>
        <Field label="Credential URL" htmlFor="cert-url" error={e("credentialUrl")} hint="Public verification link, if the issuer provides one." className="sm:col-span-2">
          <Input {...aria("cert-url", e("credentialUrl"), true)} type="url" inputMode="url" placeholder="https://…" {...register("credentialUrl")} />
        </Field>
      </div>
      <DialogFormFooter pending={save.pending} onCancel={onDone} submitLabel={item ? "Save changes" : "Add certification"} />
    </form>
  );
}
