"use client";
import { Briefcase, Check, FileText, FolderGit2, GraduationCap, Award, Sparkles, UploadCloud, User, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { useAction } from "@/lib/hooks/use-action";
import type { ImportPreview } from "@/lib/resume/schema";
import type { Result } from "@/lib/result";
import { cn } from "@/lib/utils";
import { applyImportAction } from "@/server/actions/import";

const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const BASICS_LABEL: Record<string, string> = {
  fullName: "Name",
  email: "Email",
  phone: "Phone",
  location: "Location",
  linkedinUrl: "LinkedIn",
  githubUrl: "GitHub",
  portfolioUrl: "Website",
  currentTitle: "Current title",
  summary: "Summary",
};

export function ImportFlow({ aiEnabled }: { aiEnabled: boolean }) {
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const [done, setDone] = React.useState<Awaited<ReturnType<typeof applyImportAction>> | null>(null);

  if (done?.ok) return <Done result={done.data} />;
  if (!preview) return <UploadStep aiEnabled={aiEnabled} onParsed={setPreview} />;
  return <ReviewStep preview={preview} onChange={setPreview} onBack={() => setPreview(null)} onDone={setDone} />;
}

/* ------------------------------------------------------------------ upload */

function UploadStep({ aiEnabled, onParsed }: { aiEnabled: boolean; onParsed: (p: ImportPreview) => void }) {
  const [files, setFiles] = React.useState<File[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [drag, setDrag] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      if (!/\.(pdf|docx)$/i.test(f.name)) {
        toast.error(`${f.name}: only PDF and DOCX files are supported.`);
        continue;
      }
      if (f.size > MAX_BYTES) {
        toast.error(`${f.name} is larger than 5 MB.`);
        continue;
      }
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue;
      if (next.length >= MAX_FILES) {
        toast.error(`You can import up to ${MAX_FILES} resumes at a time.`);
        break;
      }
      next.push(f);
    }
    setFiles(next);
  };

  const submit = async () => {
    setBusy(true);
    try {
      const fd = new FormData();
      for (const f of files) fd.append("files", f);
      const res = (await fetch("/api/import/parse", { method: "POST", body: fd }).then((r) => r.json())) as Result<ImportPreview>;
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      onParsed(res.data);
    } catch {
      toast.error("Upload failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex max-w-5xl flex-col gap-5">
      {!aiEnabled && (
        <Alert tone="info" title="Reading with rule-based parsing">
          No AI provider is configured, so resumes are read with rules. It works best on resumes with clear headings (Experience, Projects, Education, Skills). You&apos;ll review everything before it&apos;s saved.
        </Alert>
      )}
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), inputRef.current?.click())}
            onDragOver={(e) => (e.preventDefault(), setDrag(true))}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              add(e.dataTransfer.files);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              drag ? "border-primary bg-primary-soft/50" : "border-primary/30 bg-[linear-gradient(180deg,color-mix(in_oklch,var(--primary)_6%,transparent),transparent)] hover:border-primary/60 hover:bg-primary-soft/30",
            )}
          >
            <span className="grid size-14 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--primary),var(--primary-2))] text-primary-foreground shadow-[0_10px_24px_-10px_var(--primary)]">
              <UploadCloud className="size-6" aria-hidden />
            </span>
            <div>
              <p className="font-medium">Drop your resumes here, or click to choose</p>
              <p className="mt-1 text-sm text-muted-foreground">PDF or DOCX · up to {MAX_FILES} files · 5 MB each. Older and newer versions are welcome: we merge them.</p>
            </div>
          </div>
          <input ref={inputRef} type="file" accept={ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden aria-label="Choose resume files" onChange={(e) => (add(e.target.files), (e.target.value = ""))} />

          {files.length > 0 && (
            <ul className="flex flex-col gap-2" aria-label="Selected files">
              {files.map((f) => (
                <li key={f.name + f.size} className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
                  <FileText className="size-4 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{Math.max(1, Math.round(f.size / 1024))} KB</span>
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((x) => x !== f))} disabled={busy}>
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Files are read in memory and not stored. Nothing is added to your profile until you confirm.</p>
            <Button onClick={submit} loading={busy} disabled={!files.length}>
              {busy ? "Reading resumes…" : `Read ${files.length > 1 ? `${files.length} resumes` : "resume"}`}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ review */

type Exp = ImportPreview["experiences"][number];
type Proj = ImportPreview["projects"][number];

function statusBadge(item: { existingId: string | null; newBullets?: number }) {
  if (!item.existingId) return <Badge tone="success">New</Badge>;
  if (item.newBullets) return <Badge tone="info">Adds {item.newBullets} bullet{item.newBullets > 1 ? "s" : ""}</Badge>;
  return <Badge tone="neutral">Already in profile</Badge>;
}

function Section({ icon: Icon, title, description, count, children, allOn, onAll }: { icon: React.ElementType; title: string; description?: string; count: string; children: React.ReactNode; allOn?: boolean; onAll?: (v: boolean) => void }) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="flex gap-3">
          <Icon className="mt-0.5 size-4.5 text-muted-foreground" aria-hidden />
          <div>
            <CardTitle>
              {title} <span className="ml-1 text-sm font-normal text-muted-foreground tabular-nums">{count}</span>
            </CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
        </div>
        {onAll && (
          <Button variant="ghost" size="sm" onClick={() => onAll(!allOn)}>
            {allOn ? "Select none" : "Select all"}
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-0">{children}</CardContent>
    </Card>
  );
}

function Check2({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--color-primary)]" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />;
}

function ReviewStep({ preview, onChange, onBack, onDone }: { preview: ImportPreview; onChange: (p: ImportPreview) => void; onBack: () => void; onDone: (r: Awaited<ReturnType<typeof applyImportAction>>) => void }) {
  const [fillBasics, setFillBasics] = React.useState<Set<string>>(new Set(preview.basicsFillable));
  const apply = useAction(applyImportAction);
  const set = <K extends keyof ImportPreview>(k: K, v: ImportPreview[K]) => onChange({ ...preview, [k]: v });
  const patchExp = (i: number, p: Partial<Exp>) => set("experiences", preview.experiences.map((e, j) => (j === i ? { ...e, ...p } : e)));
  const patchProj = (i: number, p: Partial<Proj>) => set("projects", preview.projects.map((e, j) => (j === i ? { ...e, ...p } : e)));

  const selected = {
    basics: fillBasics.size,
    skills: preview.skills.filter((s) => s.selected && !s.existing).length,
    roles: preview.experiences.filter((e) => e.selected).length,
    projects: preview.projects.filter((e) => e.selected).length,
    education: preview.education.filter((e) => e.selected && !e.existingId).length,
    certifications: preview.certifications.filter((e) => e.selected && !e.existingId).length,
  };
  const total = Object.values(selected).reduce((a, b) => a + b, 0);
  const missingDates = preview.experiences.filter((e) => e.selected && !e.existingId && !e.startDate).length;

  const submit = async () => {
    const { files: _files, ...rest } = preview;
    void _files;
    const res = await apply.run({ ...rest, basicsFillable: [...fillBasics] });
    if (res.ok) {
      toast.success("Imported into your profile");
      onDone(res);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-24">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm">
            Read <span className="font-medium">{preview.files.length} file{preview.files.length > 1 ? "s" : ""}</span>. Duplicates across files are merged: the same role or project appears once with every bullet from all versions. Untick anything you don&apos;t want, and fix details before importing.
          </p>
          <ul className="flex flex-wrap gap-2">
            {preview.files.map((f) => (
              <li key={f.name}>
                <Badge tone={f.warnings.some((w) => w.startsWith("Skipped")) ? "danger" : "outline"}>
                  <FileText /> {f.name} · {f.mode === "ai" ? "AI" : "rules"}
                </Badge>
              </li>
            ))}
          </ul>
          {preview.files.flatMap((f) => f.warnings.map((w) => `${f.name}: ${w}`)).map((w) => (
            <Alert key={w} tone="warning">{w}</Alert>
          ))}
        </CardContent>
      </Card>

      {preview.basicsFillable.length > 0 && (
        <Section icon={User} title="Contact & headline" description="Only fields that are empty in your profile are filled. Existing values are kept." count={`${fillBasics.size} of ${preview.basicsFillable.length}`}>
          {preview.basicsFillable.map((k) => (
            <label key={k} className="flex items-start gap-3 rounded-lg border border-border px-3 py-2.5">
              <Check2 checked={fillBasics.has(k)} label={`Import ${BASICS_LABEL[k]}`} onChange={(v) => {
                const n = new Set(fillBasics);
                if (v) n.add(k);
                else n.delete(k);
                setFillBasics(n);
              }} />
              <span className="w-28 shrink-0 text-sm text-muted-foreground">{BASICS_LABEL[k]}</span>
              <span className={cn("min-w-0 flex-1 text-sm", k === "summary" ? "line-clamp-3" : "truncate")}>{preview.basics[k as keyof typeof preview.basics]}</span>
            </label>
          ))}
        </Section>
      )}

      <Section
        icon={Sparkles}
        title="Skills"
        description="Click a skill to include or skip it. Skills already in your profile are shown greyed out."
        count={`${selected.skills} new`}
        allOn={preview.skills.filter((s) => !s.existing).every((s) => s.selected)}
        onAll={(v) => set("skills", preview.skills.map((s) => (s.existing ? s : { ...s, selected: v })))}
      >
        {preview.skills.length === 0 ? (
          <p className="text-sm text-muted-foreground">No skills found.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {preview.skills.map((s, i) => (
              <button
                key={s.slug}
                type="button"
                disabled={s.existing}
                aria-pressed={s.selected}
                onClick={() => set("skills", preview.skills.map((x, j) => (j === i ? { ...x, selected: !x.selected } : x)))}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] transition-colors",
                  s.existing
                    ? "cursor-default border-border text-muted-foreground"
                    : s.selected
                      ? "border-primary bg-primary-soft text-primary-soft-foreground"
                      : "border-border text-muted-foreground line-through decoration-1 hover:border-border-strong",
                )}
              >
                {(s.selected || s.existing) && <Check className="size-3.5" aria-hidden />} {s.name}
              </button>
            ))}
          </div>
        )}
      </Section>

      <Section
        icon={Briefcase}
        title="Experience"
        count={`${selected.roles} of ${preview.experiences.length}`}
        allOn={preview.experiences.every((e) => e.selected)}
        onAll={(v) => set("experiences", preview.experiences.map((e) => ({ ...e, selected: v })))}
      >
        {preview.experiences.length === 0 && <p className="text-sm text-muted-foreground">No roles found. You can add them on the Experience page.</p>}
        {preview.experiences.map((e, i) => (
          <div key={e.key} className={cn("rounded-lg border px-4 py-3", e.selected ? "border-border" : "border-dashed border-border opacity-60")}>
            <div className="flex items-start gap-3">
              <Check2 checked={e.selected} onChange={(v) => patchExp(i, { selected: v })} label={`Import ${e.title} at ${e.company}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {statusBadge(e)}
                  <span className="text-xs text-muted-foreground">from {e.sources.join(", ")}</span>
                </div>
                {e.existingId ? (
                  <p className="mt-1.5 font-medium">
                    {e.title} <span className="font-normal text-muted-foreground">at {e.company}</span>
                  </p>
                ) : (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <Input aria-label="Job title" value={e.title} onChange={(ev) => patchExp(i, { title: ev.target.value })} placeholder="Job title" />
                    <Input aria-label="Company" value={e.company} onChange={(ev) => patchExp(i, { company: ev.target.value })} placeholder="Company" />
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      Start
                      <Input type="month" aria-label="Start month" value={e.startDate?.slice(0, 7) ?? ""} onChange={(ev) => patchExp(i, { startDate: ev.target.value || null })} aria-invalid={e.selected && !e.startDate} className="h-8 min-w-0 flex-1" />
                    </label>
                    <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      End
                      <Input type="month" aria-label="End month" value={e.current ? "" : (e.endDate?.slice(0, 7) ?? "")} disabled={e.current} onChange={(ev) => patchExp(i, { endDate: ev.target.value || null })} className="h-8 min-w-0 flex-1" />
                      <span className="flex items-center gap-1 whitespace-nowrap">
                        <input type="checkbox" checked={e.current} onChange={(ev) => patchExp(i, { current: ev.target.checked })} className="accent-[var(--color-primary)]" /> Current
                      </span>
                    </label>
                  </div>
                )}
                <Bullets bullets={e.bullets} onChange={(b) => patchExp(i, { bullets: b })} />
                {e.skills.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Technologies: {e.skills.join(", ")}</p>}
              </div>
            </div>
          </div>
        ))}
      </Section>

      <Section
        icon={FolderGit2}
        title="Projects"
        description="Imported projects are marked completed. They can appear on tailored resumes."
        count={`${selected.projects} of ${preview.projects.length}`}
        allOn={preview.projects.every((e) => e.selected)}
        onAll={(v) => set("projects", preview.projects.map((e) => ({ ...e, selected: v })))}
      >
        {preview.projects.length === 0 && <p className="text-sm text-muted-foreground">No projects found. You can add them on the Projects page.</p>}
        {preview.projects.map((p, i) => (
          <div key={p.key} className={cn("rounded-lg border px-4 py-3", p.selected ? "border-border" : "border-dashed border-border opacity-60")}>
            <div className="flex items-start gap-3">
              <Check2 checked={p.selected} onChange={(v) => patchProj(i, { selected: v })} label={`Import project ${p.title}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {statusBadge(p)}
                  <span className="text-xs text-muted-foreground">from {p.sources.join(", ")}</span>
                </div>
                {p.existingId ? (
                  <p className="mt-1.5 font-medium">{p.title}</p>
                ) : (
                  <Input className="mt-2" aria-label="Project title" value={p.title} onChange={(ev) => patchProj(i, { title: ev.target.value })} />
                )}
                {p.description && <p className="mt-1.5 text-sm text-muted-foreground">{p.description}</p>}
                <Bullets bullets={p.bullets} onChange={(b) => patchProj(i, { bullets: b })} />
                {p.skills.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Technologies: {p.skills.join(", ")}</p>}
              </div>
            </div>
          </div>
        ))}
      </Section>

      {(preview.education.length > 0 || preview.certifications.length > 0) && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Section icon={GraduationCap} title="Education" count={`${selected.education} new`}>
            {preview.education.length === 0 && <p className="text-sm text-muted-foreground">None found.</p>}
            {preview.education.map((e, i) => (
              <label key={e.key} className="flex items-start gap-3 rounded-lg border border-border px-3 py-2.5">
                <Check2 checked={e.selected && !e.existingId} onChange={(v) => set("education", preview.education.map((x, j) => (j === i ? { ...x, selected: v } : x)))} label={`Import ${e.degree}`} />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-medium">{e.degree}{e.field ? ` in ${e.field}` : ""}</span>
                  <span className="block text-muted-foreground">{e.institution || "Institution not found"}{e.endDate ? ` · ${e.endDate.slice(0, 4)}` : ""}</span>
                </span>
                {e.existingId && <Badge>In profile</Badge>}
              </label>
            ))}
          </Section>
          <Section icon={Award} title="Certifications" count={`${selected.certifications} new`}>
            {preview.certifications.length === 0 && <p className="text-sm text-muted-foreground">None found.</p>}
            {preview.certifications.map((c, i) => (
              <div key={c.key} className="flex items-start gap-3 rounded-lg border border-border px-3 py-2.5">
                <Check2 checked={c.selected && !c.existingId} onChange={(v) => set("certifications", preview.certifications.map((x, j) => (j === i ? { ...x, selected: v } : x)))} label={`Import ${c.name}`} />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{c.name}</p>
                  {c.existingId ? (
                    <p className="text-muted-foreground">{c.issuer}</p>
                  ) : (
                    <Input className="mt-1.5 h-8" aria-label={`Issuer of ${c.name}`} placeholder="Issuer (required)" value={c.issuer} aria-invalid={c.selected && !c.issuer} onChange={(ev) => set("certifications", preview.certifications.map((x, j) => (j === i ? { ...x, issuer: ev.target.value } : x)))} />
                  )}
                </div>
                {c.existingId && <Badge>In profile</Badge>}
              </div>
            ))}
          </Section>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80 lg:left-60">
        <div className="mx-auto flex max-w-[100rem] flex-wrap items-center justify-between gap-3 px-6 py-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {missingDates ? (
              <span className="text-warning-ink">{missingDates} role{missingDates > 1 ? "s need" : " needs"} a start date.</span>
            ) : (
              <>
                <span className="font-medium text-foreground tabular-nums">{total}</span> item{total === 1 ? "" : "s"} will be added or updated
              </>
            )}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onBack} disabled={apply.pending}>Start over</Button>
            <Button onClick={submit} loading={apply.pending} disabled={!total || missingDates > 0}>
              Import into profile
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Bullets({ bullets, onChange }: { bullets: string[]; onChange: (b: string[]) => void }) {
  const [open, setOpen] = React.useState(false);
  if (!bullets.length) return null;
  const shown = open ? bullets : bullets.slice(0, 3);
  return (
    <ul className="mt-2.5 flex flex-col gap-1">
      {shown.map((b, i) => (
        <li key={i} className="group flex items-start gap-2 text-sm text-foreground/85">
          <span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1">{b}</span>
          <button type="button" onClick={() => onChange(bullets.filter((_, j) => j !== i))} className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 group-hover:opacity-100" aria-label="Remove this bullet">
            <X className="size-3.5" />
          </button>
        </li>
      ))}
      {bullets.length > 3 && (
        <li>
          <button type="button" className="text-xs font-medium text-primary-soft-foreground hover:underline" onClick={() => setOpen(!open)}>
            {open ? "Show fewer" : `Show all ${bullets.length} bullets`}
          </button>
        </li>
      )}
    </ul>
  );
}

/* -------------------------------------------------------------------- done */

function Done({ result }: { result: { basics: number; skills: number; roles: number; projects: number; education: number; certifications: number } }) {
  const router = useRouter();
  const rows = [
    ["Roles", result.roles, "/dashboard/experience"],
    ["Projects", result.projects, "/dashboard/projects"],
    ["Skills", result.skills, "/dashboard/skills"],
    ["Education", result.education, "/dashboard/education"],
    ["Certifications", result.certifications, "/dashboard/certifications"],
    ["Profile fields", result.basics, "/dashboard/profile"],
  ] as const;
  return (
    <Card className="max-w-4xl">
      <CardContent className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-success-soft text-success"><Check className="size-5" aria-hidden /></span>
          <div>
            <p className="font-semibold">Your profile is updated</p>
            <p className="text-sm text-muted-foreground">Next, add a job description and create a resume tailored to it.</p>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {rows.map(([label, n, href]) => (
            <li key={label}>
              <Link href={href} className="flex flex-col rounded-lg border border-border px-3 py-2.5 hover:bg-surface-2">
                <span className="text-xl font-semibold tabular-nums">{n}</span>
                <span className="text-xs text-muted-foreground">{label} added or updated</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => router.push("/dashboard/jobs/new")}>Add a job description</Button>
          <Button variant="secondary" onClick={() => location.reload()}>Import more resumes</Button>
        </div>
      </CardContent>
    </Card>
  );
}
