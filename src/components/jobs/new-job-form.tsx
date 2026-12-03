"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardPaste, FileText, FileUp, Loader2, UploadCloud, X } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAction } from "@/lib/hooks/use-action";
import type { Result } from "@/lib/result";
import { cn } from "@/lib/utils";
import { createJobSchema } from "@/lib/validation/jobs";
import { createJobAction } from "@/server/actions/jobs";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_CHARS = 30_000;
const ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type PasteValues = z.input<typeof createJobSchema>;

function showWarnings(warnings: string[] | undefined) {
  for (const w of warnings ?? []) toast.warning(w);
}

export function NewJobForm({ aiEnabled }: { aiEnabled: boolean }) {
  const [tab, setTab] = React.useState("paste");
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      {!aiEnabled && (
        <Alert tone="info" title="No AI provider configured">
          Requirements will be extracted with rule-based parsing; you can review and edit them.
        </Alert>
      )}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="How to add the job description">
          <TabsTrigger value="paste"><ClipboardPaste /> Paste text</TabsTrigger>
          <TabsTrigger value="upload"><FileUp /> Upload file</TabsTrigger>
        </TabsList>
        <TabsContent value="paste">
          <PasteForm aiEnabled={aiEnabled} />
        </TabsContent>
        <TabsContent value="upload">
          <UploadForm aiEnabled={aiEnabled} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PasteForm({ aiEnabled }: { aiEnabled: boolean }) {
  const router = useRouter();
  const form = useForm<PasteValues>({ resolver: zodResolver(createJobSchema), defaultValues: { rawText: "", title: "", company: "" } });
  const { register, handleSubmit, setError, formState: { errors } } = form;
  const { run, pending } = useAction(createJobAction);
  const len = form.watch("rawText")?.length ?? 0;

  const onSubmit = handleSubmit(async (values) => {
    const res = await run(values);
    if (res.ok) {
      toast.success("Job description saved");
      showWarnings(res.data.warnings);
      router.push(`/dashboard/jobs/${res.data.id}`);
    } else if (res.error.fieldErrors) {
      for (const [k, msgs] of Object.entries(res.error.fieldErrors)) {
        if (k === "rawText" || k === "title" || k === "company") setError(k, { message: msgs[0] });
      }
    }
  });

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="flex flex-col gap-5">
          <Field
            label="Job description"
            htmlFor="rawText"
            required
            error={errors.rawText?.message}
            hint={<span className="tabular-nums">{len.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters · include requirements and responsibilities</span>}
          >
            <Textarea
              id="rawText"
              rows={14}
              placeholder="Paste the full job posting here…"
              className="min-h-72 font-[inherit]"
              aria-invalid={!!errors.rawText}
              aria-describedby={errors.rawText ? "rawText-error" : "rawText-hint"}
              {...register("rawText")}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Job title" htmlFor="title" error={errors.title?.message} hint="Optional — overrides the detected title">
              <Input id="title" placeholder="e.g. Senior Frontend Engineer" aria-invalid={!!errors.title} {...register("title")} />
            </Field>
            <Field label="Company" htmlFor="company" error={errors.company?.message} hint="Optional — overrides the detected company">
              <Input id="company" placeholder="e.g. Acme Inc." aria-invalid={!!errors.company} {...register("company")} />
            </Field>
          </div>
        </CardContent>
        <CardFooter className="justify-between">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {pending ? (aiEnabled ? "Extracting requirements with AI…" : "Parsing requirements…") : "You'll be able to review every requirement next."}
          </p>
          <Button type="submit" loading={pending}>Save & extract</Button>
        </CardFooter>
      </form>
    </Card>
  );
}

type Stage = "idle" | "uploading" | "done";

function UploadForm({ aiEnabled }: { aiEnabled: boolean }) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [drag, setDrag] = React.useState(false);
  const [stage, setStage] = React.useState<Stage>("idle");
  const busy = stage !== "idle";

  const pick = (f: File | undefined | null) => {
    setError(null);
    if (!f) return;
    const name = f.name.toLowerCase();
    if (!(name.endsWith(".pdf") || name.endsWith(".docx"))) {
      setFile(null);
      setError("Only PDF and DOCX files are supported.");
      return;
    }
    if (f.size > MAX_BYTES) {
      setFile(null);
      setError(`This file is ${(f.size / 1024 / 1024).toFixed(1)} MB. The limit is 5 MB.`);
      return;
    }
    if (f.size === 0) {
      setFile(null);
      setError("This file is empty.");
      return;
    }
    setFile(f);
  };

  const upload = async () => {
    if (!file) {
      setError("Choose a PDF or DOCX file first.");
      return;
    }
    setStage("uploading");
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/jobs/upload", { method: "POST", body: fd });
      const json = (await res.json().catch(() => null)) as Result<{ id: string; warnings?: string[] }> | null;
      if (!json) throw new Error("Upload failed. Please try again.");
      if (!json.ok) {
        setError(json.error.message);
        toast.error(json.error.message);
        setStage("idle");
        return;
      }
      setStage("done");
      toast.success("Job description saved");
      showWarnings(json.data.warnings);
      router.push(`/dashboard/jobs/${json.data.id}`);
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : "Upload failed. Please try again.";
      setError(msg);
      toast.error(msg);
      setStage("idle");
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (!busy) pick(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
            drag ? "border-primary bg-primary-soft" : "border-border-strong bg-surface-2",
            error && "border-danger/60",
          )}
        >
          <div className="mb-3 grid size-11 place-items-center rounded-xl border border-border bg-surface shadow-xs">
            <UploadCloud className="size-5 text-muted-foreground" aria-hidden />
          </div>
          <p className="text-sm font-medium">Drag & drop your job description here</p>
          <p className="mt-1 text-xs text-muted-foreground">PDF or DOCX, up to 5 MB</p>
          <Button type="button" variant="secondary" size="sm" className="mt-4" onClick={() => inputRef.current?.click()} disabled={busy}>
            Choose file
          </Button>
          <input
            ref={inputRef}
            id="jd-file"
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-label="Job description file (PDF or DOCX, up to 5 MB)"
            aria-describedby={error ? "jd-file-error" : undefined}
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
            tabIndex={-1}
          />
        </div>

        {error && (
          <p id="jd-file-error" role="alert" className="text-sm text-danger">{error}</p>
        )}

        {file && (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-3">
            <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{file.name}</p>
              <p className="text-xs tabular-nums text-muted-foreground">{(file.size / 1024).toFixed(0)} KB</p>
            </div>
            {busy ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                {stage === "done" ? "Opening…" : aiEnabled ? "Uploading & extracting with AI…" : "Uploading & parsing…"}
              </span>
            ) : (
              <Button variant="ghost" size="icon-sm" aria-label={`Remove ${file.name}`} onClick={() => setFile(null)}>
                <X />
              </Button>
            )}
          </div>
        )}
        {busy && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Processing upload" aria-busy="true">
            <div className="h-full w-full animate-pulse rounded-full bg-primary/70" />
          </div>
        )}
      </CardContent>
      <CardFooter className="justify-between">
        <p className="text-xs text-muted-foreground">Files are checked by content, not extension. Scanned images without text can&apos;t be read.</p>
        <Button onClick={upload} loading={busy} disabled={!file}>Upload & extract</Button>
      </CardFooter>
    </Card>
  );
}
