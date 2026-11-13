/**
 * Shown at once while the home page renders: a server that has been idle needs a moment to start,
 * and the first visit should not stare at a blank tab. Only here and on the catalog, which never
 * answer "not found": a loading state starts the response, so a page that might 404 would answer
 * 200 instead (title pages, the arcade and the admin keep their real status codes).
 */
export default function Loading() {
  return (
    <div className="page pb-[var(--section-y)] pt-10 md:pt-16" aria-busy="true" aria-label="Loading">
      <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <div className="h-4 w-24 animate-pulse rounded bg-surface-3" />
          <div className="mt-5 h-12 w-full max-w-lg animate-pulse rounded-[var(--radius-md)] bg-surface-2" />
          <div className="mt-3 h-12 w-2/3 max-w-sm animate-pulse rounded-[var(--radius-md)] bg-surface-2" />
          <div className="mt-6 h-5 w-full max-w-md animate-pulse rounded bg-surface-2" />
          <div className="mt-8 flex gap-3">
            <div className="h-12 w-36 animate-pulse rounded-[var(--radius-md)] bg-surface-3" />
            <div className="h-12 w-32 animate-pulse rounded-[var(--radius-md)] bg-surface-2" />
          </div>
        </div>
        <div className="aspect-[16/10] animate-pulse rounded-[var(--radius-lg)] bg-surface-2" />
      </div>
    </div>
  );
}
