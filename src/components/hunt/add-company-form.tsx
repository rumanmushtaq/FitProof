"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { useAction } from "@/lib/hooks/use-action";
import { addHuntCompanyAction } from "@/server/actions/job-hunt";

const schema = z.object({
  ats: z.enum(["greenhouse", "ashby", "lever"]),
  token: z.string().trim().min(2, "Enter the board name").regex(/^[A-Za-z0-9._-]+$/, "Letters, numbers, dots and dashes only"),
  name: z.string().trim().min(2, "Enter the company name"),
});
type Values = z.infer<typeof schema>;

/** Adds a company's career page (Greenhouse, Ashby or Lever) to the hunt. */
export function AddCompanyForm() {
  const router = useRouter();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { ats: "greenhouse", token: "", name: "" } });
  const { run, pending } = useAction(addHuntCompanyAction, {
    onSuccess: () => {
      form.reset();
      router.refresh();
    },
    success: "Company added. Its jobs come in on the next run.",
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit((v) => run(v))} className="flex flex-col gap-3" noValidate>
      <Field label="Careers site" htmlFor="ats">
        <NativeSelect id="ats" {...form.register("ats")}>
          <option value="greenhouse">Greenhouse (boards.greenhouse.io/…)</option>
          <option value="ashby">Ashby (jobs.ashbyhq.com/…)</option>
          <option value="lever">Lever (jobs.lever.co/…)</option>
        </NativeSelect>
      </Field>
      <Field label="Board name" htmlFor="token" error={e.token?.message} hint="The last part of the careers page address, e.g. gitlab">
        <Input id="token" placeholder="gitlab" {...form.register("token")} />
      </Field>
      <Field label="Company" htmlFor="name" error={e.name?.message}>
        <Input id="name" placeholder="GitLab" {...form.register("name")} />
      </Field>
      <Button type="submit" size="sm" variant="secondary" loading={pending}><Plus /> Add company</Button>
    </form>
  );
}
