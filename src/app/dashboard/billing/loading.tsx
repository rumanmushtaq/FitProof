import { CardSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading plan and usage">
      <HeaderSkeleton actions={0} />
      <CardSkeleton rows={5} />
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <CardSkeleton rows={4} />
        <CardSkeleton rows={4} />
        <CardSkeleton rows={4} />
      </div>
    </PageSkeleton>
  );
}
