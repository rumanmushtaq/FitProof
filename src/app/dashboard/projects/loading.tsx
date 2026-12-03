import { CardListSkeleton, PageHeaderSkeleton } from "@/components/profile/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading projects">
      <PageHeaderSkeleton />
      <CardListSkeleton count={3} lines={3} />
    </div>
  );
}
