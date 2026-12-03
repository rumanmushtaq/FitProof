import { CardSkeleton, HeaderSkeleton, PageSkeleton } from "@/components/dashboard/skeletons";
import { Skeleton } from "@/components/ui/feedback";

export default function Loading() {
  return (
    <PageSkeleton label="Loading match report">
      <HeaderSkeleton actions={3} />
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-surface p-6 shadow-xs">
          <Skeleton className="size-40 rounded-full" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-52" />
        </div>
        <CardSkeleton rows={5} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <CardSkeleton rows={3} />
        <CardSkeleton rows={3} />
      </div>
      <CardSkeleton rows={6} className="mt-6" />
    </PageSkeleton>
  );
}
