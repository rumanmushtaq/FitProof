import { CardSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading settings">
      <HeaderSkeleton actions={0} />
      <div className="flex max-w-3xl flex-col gap-6">
        <CardSkeleton rows={2} />
        <CardSkeleton rows={3} />
        <CardSkeleton rows={1} />
      </div>
    </PageSkeleton>
  );
}
