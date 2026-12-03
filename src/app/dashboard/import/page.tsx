import type { Metadata } from "next";
import { ImportFlow } from "@/components/import/import-flow";
import { PageHeader } from "@/components/ui/page-header";
import { aiAvailable } from "@/server/ai/provider";
import { requireUserPage } from "@/server/auth/session";

export const metadata: Metadata = { title: "Import resumes" };

export default async function ImportPage() {
  await requireUserPage();
  return (
    <div>
      <PageHeader
        title="Import your resumes"
        description="Upload every resume you have, old and new. We pull out your roles, projects, skills, education and certifications, merge duplicates, and let you review it all before anything is saved."
      />
      <ImportFlow aiEnabled={aiAvailable("resume_extraction")} />
    </div>
  );
}
