"use client";
import { Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { useAction } from "@/lib/hooks/use-action";
import { createTailoredResumeAction } from "@/server/actions/resumes";

export function useCreateResume() {
  const router = useRouter();
  return useAction(createTailoredResumeAction, {
    onSuccess: (d) => {
      for (const n of d.notes) toast.warning(n);
      toast.success("Tailored resume created", d.claude ? { description: "Claude is rewording it for the job. This usually takes up to 15 minutes." } : undefined);
      router.push(`/dashboard/resumes/${d.id}`);
    },
  });
}

/** Primary action on a job: build a resume for it from the profile. */
export function CreateResumeButton({ jobId, blockedReason, ...props }: { jobId: string; blockedReason?: string | null } & ButtonProps) {
  const create = useCreateResume();
  return (
    <Button
      {...props}
      loading={create.pending}
      aria-disabled={blockedReason ? true : undefined}
      className={blockedReason ? "opacity-60" : props.className}
      onClick={() => (blockedReason ? toast.info(blockedReason) : void create.run(jobId))}
    >
      <Wand2 /> {create.pending ? "Building resume…" : "Create tailored resume"}
    </Button>
  );
}

/** Pick a saved job and build a resume for it. */
export function CreateResumeFromJob({ jobs }: { jobs: { id: string; title: string; company: string | null }[] }) {
  const [jobId, setJobId] = React.useState(jobs[0]?.id ?? "");
  const create = useCreateResume();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect aria-label="Job to tailor for" value={jobId} onChange={(e) => setJobId(e.target.value)} className="h-9 w-[22rem] max-w-full">
        {jobs.map((j) => (
          <option key={j.id} value={j.id}>{j.title}{j.company ? ` – ${j.company}` : ""}</option>
        ))}
      </NativeSelect>
      <Button loading={create.pending} disabled={!jobId} onClick={() => create.run(jobId)}>
        <Wand2 /> {create.pending ? "Building…" : "Create tailored resume"}
      </Button>
    </div>
  );
}
