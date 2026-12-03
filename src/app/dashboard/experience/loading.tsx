import { CardListSkeleton, PageHeaderSkeleton } from "@/components/profile/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading experience">
      <PageHeaderSkeleton />
      <CardListSkeleton count={3} lines={4} />
    </div>
  );
}
