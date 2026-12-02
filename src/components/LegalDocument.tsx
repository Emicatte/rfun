import { Fragment } from "react";
import type { LegalBlock, LegalDoc } from "@/content/legal";

/** E-mail addresses and https:// links become links; a trailing ) . , ; stays text. */
const LINK = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+|https:\/\/[^\s)]+[^\s).,;:])/g;

function Text({ text }: { text: string }) {
  const parts = text.split(LINK);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
        const email = !part.startsWith("https://");
        return (
          <a key={i} href={email ? `mailto:${part}` : part} className="break-words" {...(email ? {} : { rel: "noopener" })}>
            {part}
          </a>
        );
      })}
    </>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === "string")
    return (
      <p>
        <Text text={block} />
      </p>
    );
  return (
    <ul>
      {block.list.map((item) => (
        <li key={item}>
          <Text text={item} />
        </li>
      ))}
    </ul>
  );
}

/** The body of a legal document (the page supplies the title). */
export function LegalDocument({ doc, lang }: { doc: LegalDoc; lang: string }) {
  return (
    <div lang={lang} className="space-y-5">
      <p className="text-body-sm text-ink-2">{doc.effective}</p>
      {doc.intro.map((b, i) => (
        <Block key={`i${i}`} block={b} />
      ))}
      {doc.sections.map((s) => (
        <section key={s.title} className="space-y-4">
          <h2>{s.title}</h2>
          {s.body.map((b, i) => (
            <Block key={i} block={b} />
          ))}
        </section>
      ))}
    </div>
  );
}
