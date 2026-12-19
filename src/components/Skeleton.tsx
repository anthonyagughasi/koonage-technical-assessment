export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-4 px-4 py-3.5">
          <div className="h-3.5 w-24 animate-pulse rounded bg-porcelain-200" />
          <div className="h-3.5 flex-1 animate-pulse rounded bg-porcelain-200" />
          <div className="hidden h-3.5 w-28 animate-pulse rounded bg-porcelain-200 md:block" />
          <div className="h-3.5 w-16 animate-pulse rounded bg-porcelain-200" />
          <div className="h-3.5 w-20 animate-pulse rounded bg-porcelain-200" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-lg border border-porcelain-200 bg-white p-5"
        >
          <div className="h-3 w-24 animate-pulse rounded bg-porcelain-200" />
          <div className="mt-3 h-7 w-16 animate-pulse rounded bg-porcelain-200" />
        </div>
      ))}
    </div>
  );
}
