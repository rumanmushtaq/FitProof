import { CardSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading settings">
      <HeaderSkeleton actions={0} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <CardSkeleton rows={2} />
        <CardSkeleton rows={3} />
        <CardSkeleton rows={1} />
      </div>
    </PageSkeleton>
  );
}
