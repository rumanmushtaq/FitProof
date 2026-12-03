import type { Metadata } from "next";
import { CertificationsManager } from "@/components/profile/certifications-manager";
import type { CertificationItem } from "@/components/profile/types";
import { requireUserPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { listCertifications } from "@/server/services/profile";

export const metadata: Metadata = { title: "Certifications" };

/**
 * Dates are captured at month precision (stored as the 1st), so a certificate
 * stays valid through the end of its expiry month.
 */
function expiryState(expiry: string | null, now: Date): CertificationItem["expiry"] {
  if (!expiry) return "none";
  const [y, m] = expiry.split("-").map(Number);
  const diff = y * 12 + (m - 1) - (now.getFullYear() * 12 + now.getMonth());
  if (diff < 0) return "expired";
  if (diff <= 2) return "soon";
  return "valid";
}

export default async function CertificationsPage() {
  const user = await requireUserPage();
  const db = await getDb();
  const rows = await listCertifications(db, user.id);
  const now = new Date();
  const items: CertificationItem[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    issuer: r.issuer,
    issueDate: r.issueDate,
    expiryDate: r.expiryDate,
    credentialUrl: r.credentialUrl,
    expiry: expiryState(r.expiryDate, now),
  }));
  return <CertificationsManager items={items} />;
}
