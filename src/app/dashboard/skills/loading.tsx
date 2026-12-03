import { PageHeaderSkeleton } from "@/components/profile/skeletons";
import { Skeleton } from "@/components/ui/feedback";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading skills">
      <PageHeaderSkeleton action={false} />
      <div className="flex flex-col gap-6">
        <div className="rounded-xl border border-border bg-surface p-5 shadow-xs">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-2 h-3.5 w-80 max-w-full" />
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_180px_96px_110px]">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-9" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="rounded-xl border border-border bg-surface px-4 py-3 shadow-xs">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2 h-6 w-8" />
            </div>
          ))}
        </div>
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="rounded-xl border border-border bg-surface px-5 py-5 shadow-xs">
            <Skeleton className="h-4 w-36" />
            <div className="mt-3 divide-y divide-border">
              {Array.from({ length: 4 }, (_, j) => (
                <div key={j} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex gap-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-2 w-28" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
