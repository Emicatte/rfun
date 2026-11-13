export default function Loading() {
  return (
    <div className="page pb-[var(--section-y)] pt-10 md:pt-14" aria-busy="true" aria-label="Loading catalog">
      <div className="h-4 w-20 animate-pulse rounded bg-surface-3" />
      <div className="mt-4 h-12 w-2/3 max-w-xl animate-pulse rounded-[var(--radius-md)] bg-surface-2" />
      <div className="mt-8 flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-9 w-24 animate-pulse rounded-[var(--radius-sm)] bg-surface-2" />
        ))}
      </div>
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card overflow-hidden">
            <div className="aspect-[16/10] animate-pulse bg-surface-2" />
            <div className="space-y-2 p-5">
              <div className="h-3 w-24 animate-pulse rounded bg-surface-3" />
              <div className="h-5 w-1/2 animate-pulse rounded bg-surface-2" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-surface-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
