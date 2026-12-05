import { Sidebar } from "@/components/app/sidebar";
import { Topbar } from "@/components/app/topbar";
import { VerifyBanner } from "@/components/app/verify-banner";
import { requireUserPage } from "@/server/auth/session";
import { emailConfigured } from "@/server/email";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUserPage();
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col bg-[radial-gradient(56rem_22rem_at_75%_-6rem,color-mix(in_oklch,var(--primary)_11%,transparent),transparent)] bg-no-repeat">
        <Topbar user={{ name: user.name, email: user.email }} />
        {/* No banner while the server cannot send mail: its button could only fail. */}
        {!user.emailVerified && emailConfigured() && <VerifyBanner />}
        <main className="mx-auto w-full max-w-[100rem] flex-1 px-4 py-8 sm:px-6 lg:px-8 2xl:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
