import { PageHeaderSkeleton } from "@/components/profile/skeletons";
import { Skeleton } from "@/components/ui/feedback";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading education">
      <PageHeaderSkeleton />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="flex gap-4 rounded-xl border border-border bg-surface p-5 shadow-xs">
            <Skeleton className="size-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-64 max-w-full" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3.5 w-36" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
