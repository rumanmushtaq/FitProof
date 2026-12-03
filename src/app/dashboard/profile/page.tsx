import type { Metadata } from "next";
import { CompletenessCard } from "@/components/profile/completeness-card";
import { ProfileForm, type ProfileFormValues } from "@/components/profile/profile-form";
import { PageHeader } from "@/components/ui/page-header";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { getFullProfile, profileCompleteness } from "@/server/services/profile";

export const metadata: Metadata = { title: "Personal info" };

export default async function ProfilePage() {
  const user = await requireUserPage();
  const db = await getDb();
  const full = await getFullProfile(db, user.id);
  const { score, missing } = profileCompleteness(full);
  const p = full.profile;

  const initial: ProfileFormValues = {
    fullName: p?.fullName ?? user.name ?? "",
    professionalEmail: p?.professionalEmail ?? "",
    phone: p?.phone ?? "",
    location: p?.location ?? "",
    linkedinUrl: p?.linkedinUrl ?? "",
    githubUrl: p?.githubUrl ?? "",
    portfolioUrl: p?.portfolioUrl ?? "",
    currentTitle: p?.currentTitle ?? "",
    yearsExperience: p?.yearsExperience ?? null,
    careerObjective: p?.careerObjective ?? "",
    summary: p?.summary ?? "",
    preferredTitles: p?.preferredTitles ?? [],
  };

  return (
    <>
      <PageHeader
        title="Personal info"
        description="Your contact details and professional positioning. This is the single source of truth for every resume and match score."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 min-w-0 lg:order-1">
          <ProfileForm initial={initial} isNew={!p} />
        </div>
        <aside className="order-1 lg:sticky lg:top-6 lg:order-2">
          <CompletenessCard score={score} missing={missing} />
        </aside>
      </div>
    </>
  );
}
