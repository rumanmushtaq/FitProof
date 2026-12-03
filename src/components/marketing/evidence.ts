/**
 * Marketing copy for the matching engine's evidence statuses. Mirrors the table in
 * docs/ARCHITECTURE.md §5 (credits are the engine defaults).
 */
export type EvidenceTone = "success" | "primary" | "warning" | "info" | "danger";

export const EVIDENCE_STATUSES: { key: string; label: string; tone: EvidenceTone; credit: string; description: string }[] = [
  {
    key: "demonstrated_employment",
    label: "Demonstrated in employment",
    tone: "success",
    credit: "Full credit",
    description: "The skill is linked to a role in your work history, scaled by years against what the job asks for.",
  },
  {
    key: "demonstrated_project",
    label: "Demonstrated in a project",
    tone: "primary",
    credit: "High credit",
    description: "The skill is backed by a verified project you built, not just a mention.",
  },
  {
    key: "listed_only",
    label: "Listed only",
    tone: "warning",
    credit: "Partial credit",
    description: "It's in your skills list, but nothing in your experience or projects shows it in use.",
  },
  {
    key: "needs_verification",
    label: "Needs verification",
    tone: "info",
    credit: "Low credit",
    description: "Only a related or unverified match was found. Confirm it and the evidence gets stronger.",
  },
  {
    key: "missing",
    label: "Missing",
    tone: "danger",
    credit: "No credit",
    description: "Nothing in your profile covers this requirement yet. This is your gap list.",
  },
];
