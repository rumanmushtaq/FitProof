import { PageHeaderSkeleton } from "@/components/profile/skeletons";
import { Skeleton } from "@/components/ui/feedback";

function FormCardSkeleton({ fields }: { fields: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-xs">
      <div className="flex gap-3">
        <Skeleton className="size-9 rounded-lg" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: fields }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-9" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading profile">
      <PageHeaderSkeleton action={false} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 flex flex-col gap-6 lg:order-1">
          <FormCardSkeleton fields={4} />
          <FormCardSkeleton fields={3} />
          <FormCardSkeleton fields={4} />
        </div>
        <div className="order-1 rounded-xl border border-border bg-surface p-5 shadow-xs lg:order-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-2 h-3.5 w-full" />
          <Skeleton className="mt-6 h-7 w-16" />
          <Skeleton className="mt-3 h-1.5 w-full" />
          <div className="mt-5 space-y-3">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}
