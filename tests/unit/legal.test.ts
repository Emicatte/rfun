import { describe, expect, it } from "vitest";
import { COMPANY } from "@/content/company";
import { LEGAL_DOCS, legalDoc, PRIVACY_EFFECTIVE_DATE, TERMS_EFFECTIVE_DATE, TERMS_VERSION, type LegalDoc } from "@/content/legal";
import { LOCALES, type Locale } from "@/i18n/config";
import { DICTIONARIES } from "@/i18n/dictionaries";

// Audit 2026-12-02: the Terms said "Not yet published", the Privacy page was a "Draft" that
// promised a contact "will be added", and other pages said things were coming "yet". The legal
// documents are now complete; nothing provisional may come back on public pages.

function text(doc: LegalDoc): string {
  const blocks = [...doc.intro, ...doc.sections.flatMap((s) => [s.title, ...s.body])];
  return [doc.title, doc.effective, ...blocks.map((b) => (typeof b === "string" ? b : b.list.join("\n")))].join("\n");
}

/** Wording that marks unfinished text, by language. */
const PROVISIONAL: Record<Locale, RegExp> = {
  en: /\b(draft|not yet|coming soon|TBD|TODO|will be (added|published)|to be confirmed|placeholder|lorem)\b|\byet\b/i,
  it: /\b(bozza|non (è |sono )?ancora|prossimamente|sar(à|anno) (aggiunt|pubblicat)|da definire|in arrivo)/i,
  es: /\b(borrador|aún no|todavía no|próximamente|se (añadirá|publicará)|por definir)/i,
  pt: /\b(rascunho|ainda não|em breve|será (adicionad|publicad)|a definir)/i,
  tr: /(taslak|henüz|yakında|eklenecek|yayımlanacak)/i,
  ru: /(черновик|пока не|ещё не|скоро появ|будет (добавлен|опубликован))/i,
  de: /\b(Entwurf|noch nicht|demnächst|wird (ergänzt|hinzugefügt|veröffentlicht))/i,
  fr: /\b(brouillon|pas encore|bientôt|sera (ajouté|publié)|à venir)/i,
  ar: /(مسودة|حتى الآن|قريبًا|سيُضاف|ستُضاف|سيُنشر|بعد\.)/,
};

/** Dictionary sections shown on public pages (not the signed-in profile or the recharge flow). */
const PUBLIC_SECTIONS = ["meta", "common", "nav", "footer", "home", "product", "studio", "support", "legal", "signin"] as const;

function strings(obj: unknown, out: string[] = []): string[] {
  if (typeof obj === "string") out.push(obj);
  else if (obj && typeof obj === "object") for (const v of Object.values(obj)) strings(v, out);
  return out;
}

describe("legal documents", () => {
  it("are complete in every language they are written in, with the same structure", () => {
    for (const kind of ["terms", "privacy"] as const) {
      const en = LEGAL_DOCS[kind].en;
      for (const [locale, doc] of Object.entries(LEGAL_DOCS[kind])) {
        expect(doc.sections.length, `${kind} ${locale}`).toBe(en.sections.length);
        doc.sections.forEach((s, i) => {
          expect(s.title, `${kind} ${locale}`).toMatch(new RegExp(`^${i + 1}\\. \\S`));
          expect(s.body.length, `${kind} ${locale} ${s.title}`).toBeGreaterThan(0);
        });
        // Same number of paragraphs and list items as the English text: nothing left untranslated or dropped.
        const shape = (d: LegalDoc) => d.sections.map((s) => s.body.map((b) => (typeof b === "string" ? 1 : b.list.length)).join(","));
        expect(shape(doc), `${kind} ${locale}`).toEqual(shape(en));
      }
    }
  });

  it("contain nothing provisional and no fictitious contact", () => {
    for (const kind of ["terms", "privacy"] as const) {
      for (const [locale, doc] of Object.entries(LEGAL_DOCS[kind])) {
        const body = text(doc);
        expect(body, `${kind} ${locale}`).not.toMatch(PROVISIONAL[locale as Locale]);
        expect(body, `${kind} ${locale}`).not.toMatch(/\{\w+\}|undefined|\bXXX\b|\[.*?\]/);
        // The only e-mail address is the company's: rfun.io receives no mail.
        const emails = new Set(body.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g));
        expect([...emails], `${kind} ${locale}`).toEqual([COMPANY.email]);
      }
    }
  });

  it("name the company as the registry does, with the same details as the company page", () => {
    for (const kind of ["terms", "privacy"] as const) {
      for (const [locale, doc] of Object.entries(LEGAL_DOCS[kind])) {
        const body = text(doc);
        for (const fact of [COMPANY.legalName, COMPANY.shortName, COMPANY.registration, "Escazú, San José, Costa Rica"]) {
          expect(body, `${kind} ${locale}`).toContain(fact);
        }
      }
    }
  });

  it("carry the effective date and a dated version of the Terms", () => {
    expect(TERMS_VERSION.startsWith(TERMS_EFFECTIVE_DATE)).toBe(true);
    for (const [kind, date] of [
      ["terms", TERMS_EFFECTIVE_DATE],
      ["privacy", PRIVACY_EFFECTIVE_DATE],
    ] as const) {
      const day = Number(date.slice(8));
      for (const doc of Object.values(LEGAL_DOCS[kind])) expect(doc.effective).toMatch(new RegExp(`\\b${day}\\b.*2026`));
    }
  });

  it("say there is no money to win in the games, only credits to play or create more", () => {
    const noMoney: Record<string, RegExp> = {
      en: /There is no money to win on Rfun\. No game pays out money/,
      es: /En Rfun no hay dinero que ganar\. Ningún juego paga dinero/,
      it: /Su Rfun non si vince denaro\. Nessun gioco paga denaro/,
    };
    const onlyCredits: Record<string, RegExp> = {
      en: /only thing Rfun may give you is credits, which you can use only to play or create more/,
      es: /único que Rfun puede darte son créditos, que solo puedes usar para jugar o crear más/,
      it: /unica cosa che Rfun può darti sono crediti, che puoi usare solo per giocare o creare di più/,
    };
    for (const [locale, doc] of Object.entries(LEGAL_DOCS.terms)) {
      expect(text(doc), locale).toMatch(noMoney[locale]!);
      expect(text(doc), locale).toMatch(onlyCredits[locale]!);
    }
  });

  it("fall back to English, with a note in the reader's language, where there is no translation", () => {
    for (const locale of LOCALES) {
      const { doc, lang, translated } = legalDoc("terms", locale);
      if (locale === "en" || locale === "es" || locale === "it") {
        expect(translated).toBe(true);
        expect(lang).toBe(locale);
      } else {
        expect(translated).toBe(false);
        expect(doc).toBe(LEGAL_DOCS.terms.en);
        expect(DICTIONARIES[locale].legal.languageNote).not.toBe(DICTIONARIES.en.legal.languageNote);
      }
    }
  });
});

describe("public interface text", () => {
  it("says nothing is coming 'yet' in any language", () => {
    for (const locale of LOCALES) {
      const d = DICTIONARIES[locale] as unknown as Record<string, unknown>;
      for (const section of PUBLIC_SECTIONS) {
        // The "coming soon" product status is a catalog state; no published title uses it.
        const values = strings(d[section]).filter((v) => v !== (d.status as Record<string, string>).comingSoon);
        for (const v of values) expect(v, `${locale}.${section}`).not.toMatch(PROVISIONAL[locale]);
      }
    }
  });
});
