/** Long-form pages (support, legal, status): one readable column, the same type scale everywhere. */
export function Prose({ kicker, title, children }: { kicker: string; title: string; children: React.ReactNode }) {
  return (
    <div className="page max-w-3xl pb-[var(--section-y)] pt-10 md:pt-14">
      <p className="eyebrow">{kicker}</p>
      <h1 className="mt-3 text-h1 font-display">{title}</h1>
      <div className="mt-8 space-y-5 text-body-lg text-ink [&_a:not(.btn)]:font-semibold [&_a:not(.btn)]:text-accent [&_a:not(.btn)]:underline-offset-4 hover:[&_a:not(.btn)]:underline [&_h2]:mt-12 [&_h2]:text-h3 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_li]:text-body [&_ul]:space-y-2">
        {children}
      </div>
    </div>
  );
}
