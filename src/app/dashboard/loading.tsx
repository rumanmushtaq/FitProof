import { CardSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/dashboard/skeletons";
import { Skeleton } from "@/components/ui/feedback";

export default function Loading() {
  return (
    <PageSkeleton label="Loading overview">
      <HeaderSkeleton actions={2} />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-surface p-5 shadow-xs">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="mt-3 h-7 w-16" />
            <Skeleton className="mt-3 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <CardSkeleton rows={5} />
        <CardSkeleton rows={4} />
      </div>
    </PageSkeleton>
  );
}
