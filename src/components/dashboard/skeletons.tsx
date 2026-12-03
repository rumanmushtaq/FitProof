import { Skeleton } from "@/components/ui/feedback";

export function HeaderSkeleton({ actions = 1 }: { actions?: number }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: actions }, (_, i) => (
          <Skeleton key={i} className="h-9 w-32" />
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={`rounded-xl border border-border bg-surface p-5 shadow-xs ${className ?? ""}`}>
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-2 h-3 w-56 max-w-full" />
      <div className="mt-5 flex flex-col gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

/** Generic route-level loading state with an sr-only announcement. */
export function PageSkeleton({ children, label = "Loading" }: { children: React.ReactNode; label?: string }) {
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">{label}…</span>
      {children}
    </div>
  );
}
