export function Prose({ kicker, title, children }: { kicker: string; title: string; children: React.ReactNode }) {
  return (
    <div className="shell max-w-3xl pt-14 md:pt-20">
      <p className="text-sm font-semibold text-mute">{kicker}</p>
      <h1 className="mt-2 text-[clamp(2.2rem,5vw,3.6rem)] font-extrabold">{title}</h1>
      <div className="mt-8 space-y-5 text-paper/85 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-12 [&_h2]:font-sans [&_h2]:text-xl [&_h2]:font-bold [&_h2]:tracking-normal [&_h2]:text-paper [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
        {children}
      </div>
    </div>
  );
}
