import { CardSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading">
      <HeaderSkeleton actions={0} />
      <CardSkeleton rows={4} className="max-w-3xl" />
    </PageSkeleton>
  );
}
