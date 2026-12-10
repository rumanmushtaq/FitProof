"use client";
import { Check, Eye, Plus } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAction } from "@/lib/hooks/use-action";
import type { ResumeDocument } from "@/lib/resume/schema";
import { skillGroupLabel } from "@/lib/resume/text";
import { lookupSkill } from "@/lib/taxonomy";
import { upsertSkillAction } from "@/server/actions/profile";

export interface JobSkill {
  name: string;
  slug: string;
  importance: "required" | "preferred";
  /** The profile shows this skill (skills list, a role, a project or a bullet). */
  inProfile: boolean;
}

/** Puts a skill on the resume, in its catalog group, marked as one the job asks for. */
function addToDoc(d: ResumeDocument, s: { name: string; slug: string }) {
  for (const g of d.skills.groups) {
    const it = g.items.find((i) => i.slug === s.slug);
    if (it) {
      it.include = true;
      it.matched = true;
      return;
    }
  }
  const label = skillGroupLabel(lookupSkill(s.name)?.category ?? "other");
  let group = d.skills.groups.find((g) => g.label === label);
  if (!group) d.skills.groups.push((group = { label, items: [] }));
  group.items.unshift({ name: s.name, slug: s.slug, matched: true, include: true });
  d.skills.include = true;
}

/**
 * Every skill the job asks for, and where it stands: on the resume, in the
 * profile but not shown, or not in the profile. A skill added here goes into
 * the profile too, so every later resume uses it when a job asks for it.
 */
export function JobSkillsCard({ skills, doc, edit }: { skills: JobSkill[]; doc: ResumeDocument; edit: (fn: (d: ResumeDocument) => void) => void }) {
  const [added, setAdded] = React.useState<Set<string>>(new Set());
  const [pendingSlug, setPendingSlug] = React.useState<string | null>(null);
  const addSkill = useAction(upsertSkillAction);
  if (!skills.length) return null;

  const onResume = new Set(doc.skills.groups.flatMap((g) => g.items.filter((i) => i.include).map((i) => i.slug)));
  const inDoc = new Set(doc.skills.groups.flatMap((g) => g.items.map((i) => i.slug)));
  const status = (s: JobSkill) => (onResume.has(s.slug) ? "shown" : s.inProfile || added.has(s.slug) ? (inDoc.has(s.slug) ? "hidden" : "profile") : "missing");
  const sorted = [...skills].sort((a, b) => Number(a.importance !== "required") - Number(b.importance !== "required"));
  const shown = sorted.filter((s) => status(s) === "shown").length;

  const claim = async (s: JobSkill) => {
    setPendingSlug(s.slug);
    const res = await addSkill.run({ name: s.name, proficiency: 3 });
    setPendingSlug(null);
    if (!res.ok) return;
    setAdded((prev) => new Set(prev).add(s.slug));
    edit((d) => addToDoc(d, s));
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-medium">Skills this job asks for</p>
          <p className="text-sm tabular-nums text-muted-foreground">{shown} of {skills.length} on the resume</p>
        </div>
        <ul className="flex flex-col divide-y divide-border">
          {sorted.map((s) => {
            const st = status(s);
            return (
              <li key={s.slug} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</span>
                {s.importance === "required" ? <Badge tone="primary">Required</Badge> : <Badge>Nice to have</Badge>}
                {st === "shown" && <Badge tone="success"><Check aria-hidden /> On resume</Badge>}
                {st === "hidden" && (
                  <Button size="sm" variant="secondary" onClick={() => edit((d) => addToDoc(d, s))}><Eye /> Show</Button>
                )}
                {st === "profile" && (
                  <Button size="sm" variant="secondary" onClick={() => edit((d) => addToDoc(d, s))}><Plus /> Add to resume</Button>
                )}
                {st === "missing" && (
                  <Button size="sm" variant="ghost" loading={pendingSlug === s.slug} onClick={() => claim(s)}>
                    <Plus /> I have this skill
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-xs leading-relaxed text-muted-foreground">
          &quot;I have this skill&quot; adds it to your profile as well, so every later resume lists it whenever a job asks for it. Use it only for skills you really have. Save the resume to keep the change.
        </p>
      </CardContent>
    </Card>
  );
}
