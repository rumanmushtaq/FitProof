import { CardSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading jobs">
      <HeaderSkeleton />
      <CardSkeleton rows={5} />
    </PageSkeleton>
  );
}
