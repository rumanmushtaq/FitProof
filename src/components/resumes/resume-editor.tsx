"use client";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, Download, FileText, Gauge, Highlighter, RotateCcw, Save, Target } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, Progress } from "@/components/ui/feedback";
import { Input, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
import { useAction } from "@/lib/hooks/use-action";
import { checkResumeQuality } from "@/lib/resume/quality";
import { RESUME_TEMPLATES, type ResumeBullet, type ResumeDocument, type SectionKey } from "@/lib/resume/schema";
import { fmtRange, SECTION_TITLE } from "@/lib/resume/text";
import { cn, formatDate } from "@/lib/utils";
import { restoreResumeVersionAction, saveResumeAction } from "@/server/actions/resumes";
import { JobSkillsCard, type JobSkill } from "./job-skills-card";
import { QualityPanel } from "./quality-panel";
import { ResumePreview } from "./resume-preview";

interface Version { version: number; note: string | null; createdAt: Date | string }

export function ResumeEditor({ id, name: initialName, doc: initialDoc, versions, jobExists, jobSkills = [] }: { id: string; name: string; doc: ResumeDocument; versions: Version[]; jobExists: boolean; jobSkills?: JobSkill[] }) {
  const router = useRouter();
  const [doc, setDoc] = React.useState(initialDoc);
  const [name, setName] = React.useState(initialName);
  const [dirty, setDirty] = React.useState(false);
  const [highlight, setHighlight] = React.useState(true);

  const edit = React.useCallback((fn: (d: ResumeDocument) => void) => {
    setDoc((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setDirty(true);
  }, []);

  React.useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const save = useAction(saveResumeAction, {
    onSuccess: (d) => {
      setDoc(d.content);
      setDirty(false);
      toast.success(`Saved as version ${d.version}`);
      router.refresh();
    },
  });
  const restore = useAction(restoreResumeVersionAction, {
    onSuccess: (d) => {
      setDoc(d.content);
      setDirty(false);
      toast.success(`Restored as version ${d.version}`);
      router.refresh();
    },
  });

  const exportBtn = (format: "pdf" | "docx", label: string) =>
    dirty ? (
      <Tooltip content="Save your changes first">
        <Button variant="secondary" aria-disabled className="opacity-60" onClick={() => toast.info("Save your changes first.")}>
          <Download /> {label}
        </Button>
      </Tooltip>
    ) : (
      <a className={buttonVariants({ variant: "secondary" })} href={`/api/resumes/${id}/export?format=${format}`} download>
        <Download /> {label}
      </a>
    );

  const covered = doc.report.keywordsFound.length;
  const kwTotal = covered + doc.report.keywordsMissing.length;
  const coverage = kwTotal ? Math.round((covered / kwTotal) * 100) : 0;
  const quality = React.useMemo(() => checkResumeQuality(doc), [doc]);

  return (
    <div className="flex flex-col gap-5">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 shadow-xs">
        <Input aria-label="Resume name" value={name} onChange={(e) => (setName(e.target.value), setDirty(true))} className="h-9 min-w-48 flex-1 border-transparent bg-transparent text-[15px] font-medium shadow-none hover:border-border focus-visible:border-border" />
        <div role="radiogroup" aria-label="Template" className="flex rounded-md border border-border p-0.5">
          {RESUME_TEMPLATES.map((t) => (
            <button key={t} role="radio" aria-checked={doc.template === t} onClick={() => edit((d) => void (d.template = t))} className={cn("rounded px-3 py-1 text-[13px] capitalize", doc.template === t ? "bg-primary-soft font-medium text-primary-soft-foreground" : "text-muted-foreground hover:text-foreground")}>
              {t}
            </button>
          ))}
        </div>
        <Button variant={highlight ? "soft" : "ghost"} size="sm" aria-pressed={highlight} onClick={() => setHighlight(!highlight)}>
          <Highlighter /> Job keywords
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          {exportBtn("pdf", "PDF")}
          {exportBtn("docx", "Word")}
          <Button onClick={() => save.run(id, { name: name.trim() || initialName, content: doc })} loading={save.pending} disabled={!dirty}>
            <Save /> {dirty ? "Save" : "Saved"}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(380px,460px)_minmax(0,1fr)]">
        <Tabs defaultValue="content" className="min-w-0">
          <TabsList aria-label="Editor panels" className="h-auto max-w-full flex-wrap">
            <TabsTrigger value="content"><FileText /> Content</TabsTrigger>
            <TabsTrigger value="match"><Target /> Job fit <span className="ml-1 tabular-nums text-muted-foreground">{coverage}%</span></TabsTrigger>
            <TabsTrigger value="quality"><Gauge /> Quality <span className="ml-1 tabular-nums text-muted-foreground">{quality.score}</span></TabsTrigger>
            <TabsTrigger value="versions">Versions</TabsTrigger>
          </TabsList>

          <TabsContent value="content" className="flex flex-col gap-3">
            {doc.report.aiFlags > 0 && (
              <Alert tone="warning" title={`${doc.report.aiFlags} AI rewrite${doc.report.aiFlags > 1 ? "s were" : " was"} not used`}>
                The fact check found added numbers or names, so your original wording was kept. Look for the warning icons below.
              </Alert>
            )}
            {doc.order.map((k, idx) => (
              <SectionCard
                key={k}
                title={SECTION_TITLE[k]}
                include={doc[k].include}
                onInclude={(v) => edit((d) => void (d[k].include = v))}
                onMove={(dir) =>
                  edit((d) => {
                    const j = idx + dir;
                    if (j < 0 || j >= d.order.length) return;
                    [d.order[idx], d.order[j]] = [d.order[j], d.order[idx]];
                  })
                }
                first={idx === 0}
                last={idx === doc.order.length - 1}
              >
                <SectionBody k={k} doc={doc} edit={edit} />
              </SectionCard>
            ))}
          </TabsContent>

          <TabsContent value="match" className="flex flex-col gap-4">
            <JobSkillsCard skills={jobSkills} doc={doc} edit={edit} />
            <Card>
              <CardContent className="flex flex-col gap-4">
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <p className="font-medium">Job keywords on this resume</p>
                    <p className="tabular-nums text-sm text-muted-foreground">{covered} of {kwTotal}</p>
                  </div>
                  <Progress value={coverage} label="Keyword coverage" tone={coverage >= 70 ? "success" : coverage >= 40 ? "warning" : "danger"} />
                  {dirty && <p className="mt-1.5 text-xs text-muted-foreground">Save to update these numbers.</p>}
                </div>
                {doc.report.keywordsFound.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">On the resume</p>
                    <div className="flex flex-wrap gap-1.5">{doc.report.keywordsFound.map((k) => <Badge key={k} tone="success">{k}</Badge>)}</div>
                  </div>
                )}
                {doc.report.keywordsMissing.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Not on the resume</p>
                    <div className="flex flex-wrap gap-1.5">{doc.report.keywordsMissing.map((k) => <Badge key={k}>{k}</Badge>)}</div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Add a missing keyword only if it&apos;s true for you: edit a bullet to name it, or add the skill or project to your profile and create the resume again.</p>
                  </div>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex flex-col gap-3">
                <div>
                  <p className="font-medium">What the job asks for that your profile doesn&apos;t show</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">These are never added to your resume automatically. Close them with real work, then regenerate.</p>
                </div>
                {doc.report.gaps.length === 0 ? (
                  <p className="text-sm text-success">Your profile has evidence for every requirement.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {doc.report.gaps.map((g) => (
                      <li key={g.label} className="flex items-start gap-2 text-sm">
                        <Badge tone={g.importance === "required" ? "danger" : "neutral"} className="mt-0.5">{g.importance === "required" ? "Required" : "Nice to have"}</Badge>
                        <span>{g.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  <Link href="/dashboard/projects" className={buttonVariants({ variant: "secondary", size: "sm" })}>Add a project</Link>
                  <Link href="/dashboard/skills" className={buttonVariants({ variant: "ghost", size: "sm" })}>Add a skill</Link>
                  {doc.target && jobExists && <Link href={`/dashboard/jobs/${doc.target.jobId}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>Open the job</Link>}
                </div>
              </CardContent>
            </Card>
            <p className="text-xs text-muted-foreground">
              Built {doc.report.mode === "ai" ? "with AI wording checked against your profile" : "from your profile with rule-based selection"} on {formatDate(doc.report.generatedAt, { month: "short", day: "numeric", year: "numeric" })}.
            </p>
          </TabsContent>

          <TabsContent value="quality">
            <QualityPanel report={quality} />
          </TabsContent>

          <TabsContent value="versions">
            <Card>
              <CardContent className="py-2">
                <ul className="divide-y divide-border">
                  {versions.map((v, i) => (
                    <li key={v.version} className="flex items-center gap-3 py-2.5">
                      <span className="grid size-8 place-items-center rounded-full bg-muted text-xs font-medium tabular-nums">v{v.version}</span>
                      <span className="min-w-0 flex-1 text-sm">
                        {v.note ?? "Saved"}
                        <span className="block text-xs text-muted-foreground">{formatDate(v.createdAt, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}{i === 0 ? " · current" : ""}</span>
                      </span>
                      {i > 0 && (
                        <Button variant="ghost" size="sm" loading={restore.pending} onClick={() => (dirty && !confirm("Discard unsaved changes and restore this version?") ? undefined : restore.run(id, v.version))}>
                          <RotateCcw /> Restore
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="min-w-0 xl:sticky xl:top-6 xl:self-start">
          <div tabIndex={0} role="region" aria-label="Resume preview" className="max-h-[calc(100dvh-3rem)] overflow-auto rounded-xl bg-surface-2 p-4 ring-1 ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-6">
            <ResumePreview doc={doc} highlight={highlight} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- sections */

function SectionCard({ title, include, onInclude, onMove, first, last, children }: { title: string; include: boolean; onInclude: (v: boolean) => void; onMove: (d: -1 | 1) => void; first: boolean; last: boolean; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(true);
  return (
    <section className={cn("rounded-xl border border-border bg-surface shadow-xs", !include && "opacity-70")}>
      <header className="flex items-center gap-2 px-4 py-3">
        <input type="checkbox" checked={include} onChange={(e) => onInclude(e.target.checked)} aria-label={`Show ${title} on the resume`} className="size-4 accent-[var(--color-primary)]" />
        <button type="button" className="flex flex-1 items-center gap-1.5 text-left font-medium" onClick={() => setOpen(!open)} aria-expanded={open}>
          {title}
          <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !open && "-rotate-90")} aria-hidden />
        </button>
        <Button variant="ghost" size="icon-sm" disabled={first} onClick={() => onMove(-1)} aria-label={`Move ${title} up`}><ArrowUp /></Button>
        <Button variant="ghost" size="icon-sm" disabled={last} onClick={() => onMove(1)} aria-label={`Move ${title} down`}><ArrowDown /></Button>
      </header>
      {open && <div className="border-t border-border px-4 py-3">{children}</div>}
    </section>
  );
}

function relevanceLabel(r: number) {
  if (r >= 6) return <Badge tone="success">Strong match</Badge>;
  if (r > 0) return <Badge tone="info">Some match</Badge>;
  return <Badge>Not related</Badge>;
}

function SectionBody({ k, doc, edit }: { k: SectionKey; doc: ResumeDocument; edit: (fn: (d: ResumeDocument) => void) => void }) {
  if (k === "summary")
    return (
      <div className="flex flex-col gap-2">
        <Textarea rows={4} value={doc.summary.text} onChange={(e) => edit((d) => void (d.summary.text = e.target.value))} aria-label="Summary" />
        {doc.summary.flags.map((f) => <Flag key={f} text={f} />)}
        {doc.summary.text !== doc.summary.original && (
          <Button variant="link" size="sm" className="self-start" onClick={() => edit((d) => void (d.summary.text = d.summary.original))}><RotateCcw className="size-3.5" /> Use the original</Button>
        )}
      </div>
    );

  if (k === "skills")
    return (
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">Skills the job asks for are marked with a dot and listed first. Click to show or hide.</p>
        {doc.skills.groups.map((g, gi) => (
          <div key={g.label}>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">{g.label}</p>
            <div className="flex flex-wrap gap-1.5">
              {g.items.map((s, si) => (
                <button
                  key={s.slug}
                  type="button"
                  aria-pressed={s.include}
                  onClick={() => edit((d) => void (d.skills.groups[gi].items[si].include = !s.include))}
                  className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] transition-colors", s.include ? "border-primary/40 bg-primary-soft text-primary-soft-foreground" : "border-border text-muted-foreground hover:border-border-strong")}
                  title={s.matched ? "This job asks for it" : undefined}
                >
                  {s.matched && <span className="size-1.5 rounded-full bg-success" aria-label="matches the job" />}
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );

  if (k === "experience" || k === "projects") {
    const items = doc[k].items;
    if (!items.length) return <p className="text-sm text-muted-foreground">Nothing in your profile yet.</p>;
    return (
      <div className="flex flex-col gap-3">
        {items.map((it, ii) => (
          <div key={it.id} className={cn("rounded-lg border border-border", !it.include && "border-dashed opacity-60")}>
            <div className="flex items-start gap-2.5 px-3 py-2.5">
              <input type="checkbox" checked={it.include} onChange={(e) => edit((d) => void (d[k].items[ii].include = e.target.checked))} className="mt-1 size-4 accent-[var(--color-primary)]" aria-label={`Show ${it.title} on the resume`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="font-medium leading-snug">{it.title}</p>
                  {relevanceLabel(it.relevance)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {"company" in it ? `${it.company} · ${fmtRange(it.startDate, it.endDate)}` : it.skills.join(", ")}
                </p>
              </div>
            </div>
            {it.include && it.bullets.length > 0 && (
              <ul className="flex flex-col gap-1 border-t border-border px-3 py-2">
                {it.bullets.map((b, bi) => (
                  <BulletRow
                    key={b.id}
                    b={b}
                    first={bi === 0}
                    last={bi === it.bullets.length - 1}
                    onChange={(patch) => edit((d) => void Object.assign(d[k].items[ii].bullets[bi], patch))}
                    onMove={(dir) =>
                      edit((d) => {
                        const arr = d[k].items[ii].bullets;
                        const j = bi + dir;
                        if (j >= 0 && j < arr.length) [arr[bi], arr[j]] = [arr[j], arr[bi]];
                      })
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (k === "education")
    return (
      <ul className="flex flex-col gap-2">
        {doc.education.items.map((e, i) => (
          <li key={e.id}>
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={e.include} onChange={(ev) => edit((d) => void (d.education.items[i].include = ev.target.checked))} className="mt-0.5 size-4 accent-[var(--color-primary)]" />
              <span>{e.degree}{e.field ? ` in ${e.field}` : ""} <span className="text-muted-foreground">· {e.institution}</span></span>
            </label>
          </li>
        ))}
        {!doc.education.items.length && <p className="text-sm text-muted-foreground">No education in your profile.</p>}
      </ul>
    );

  return (
    <ul className="flex flex-col gap-2">
      {doc.certifications.items.map((c, i) => (
        <li key={c.id}>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" checked={c.include} onChange={(ev) => edit((d) => void (d.certifications.items[i].include = ev.target.checked))} className="mt-0.5 size-4 accent-[var(--color-primary)]" />
            <span>{c.name} <span className="text-muted-foreground">· {c.issuer}</span></span>
          </label>
        </li>
      ))}
      {!doc.certifications.items.length && <p className="text-sm text-muted-foreground">No certifications in your profile.</p>}
    </ul>
  );
}

function Flag({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-1.5 text-xs text-warning-ink">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {text}
    </p>
  );
}

function BulletRow({ b, onChange, onMove, first, last }: { b: ResumeBullet; onChange: (p: Partial<ResumeBullet>) => void; onMove: (d: -1 | 1) => void; first: boolean; last: boolean }) {
  const [editing, setEditing] = React.useState(false);
  return (
    <li className={cn("group flex items-start gap-2 rounded-md px-1 py-1", !b.include && "opacity-55")}>
      <input type="checkbox" checked={b.include} onChange={(e) => onChange({ include: e.target.checked })} className="mt-1 size-3.5 shrink-0 accent-[var(--color-primary)]" aria-label="Show this bullet" />
      <div className="min-w-0 flex-1">
        {editing ? (
          <Textarea autoFocus rows={3} value={b.text} onChange={(e) => onChange({ text: e.target.value })} onBlur={() => setEditing(false)} aria-label="Edit bullet" className="text-[13px]" />
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="w-full rounded text-left text-[13px] leading-snug hover:bg-surface-2" title="Click to edit">
            {b.text}
          </button>
        )}
        {b.serves.length > 0 && (
          <p className="mt-0.5 truncate text-[11.5px] text-success" title={b.serves.join(" · ")}>Matches: {b.serves.slice(0, 2).join(" · ")}{b.serves.length > 2 ? ` +${b.serves.length - 2}` : ""}</p>
        )}
        {b.flags.map((f) => <Flag key={f} text={f} />)}
        {b.text !== b.original && (
          <button type="button" className="text-[11.5px] text-primary-soft-foreground hover:underline" onClick={() => onChange({ text: b.original })}>Use original wording</button>
        )}
      </div>
      <div className="flex flex-col opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button type="button" disabled={first} onClick={() => onMove(-1)} className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Move bullet up"><ArrowUp className="size-3.5" /></button>
        <button type="button" disabled={last} onClick={() => onMove(1)} className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Move bullet down"><ArrowDown className="size-3.5" /></button>
      </div>
    </li>
  );
}
