export default function Loading() {
  return (
    <div className="shell pt-16" aria-busy="true" aria-label="Loading catalog">
      <div className="h-4 w-24 animate-pulse rounded bg-ink-3" />
      <div className="mt-4 h-14 w-2/3 animate-pulse rounded-xl bg-ink-2" />
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <div className="aspect-[16/10] animate-pulse rounded-[var(--radius-tile)] bg-ink-2" />
            <div className="mt-4 h-5 w-1/2 animate-pulse rounded bg-ink-3" />
            <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-ink-2" />
          </div>
        ))}
      </div>
    </div>
  );
}
