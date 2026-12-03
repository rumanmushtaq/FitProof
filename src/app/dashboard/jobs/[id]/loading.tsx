import { CardSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading job">
      <HeaderSkeleton actions={3} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <CardSkeleton rows={8} />
        <CardSkeleton rows={3} />
      </div>
    </PageSkeleton>
  );
}
