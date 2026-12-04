import { expect, test, type Page } from "@playwright/test";
import { HTML_LANG, LOCALES, LOCALE_NAMES, dirOf, type Locale } from "@/i18n/config";
import { DICTIONARIES } from "@/i18n/dictionaries";
import { SEED_PRODUCTS } from "@/server/catalog/seed";
import { catalogText } from "@/i18n/catalog";
import { signIn, stubExternalProducts } from "./helpers";

/**
 * Language debug sweep: every public page in every language. For each page it checks <html lang>
 * and direction, that the language menu shows the language, that no placeholder or "undefined"
 * leaked into the text, and that no English interface text (from the English dictionary) or
 * English catalog text is left on a non-English page.
 */

const SLUGS = SEED_PRODUCTS.map((p) => p.slug);
const PAGES = [
  "/",
  "/games",
  "/games?category=puzzle",
  ...SLUGS.map((s) => `/games/${s}`),
  "/rfun",
  "/arcade/ring-shift",
  "/arcade/jellymerge",
  "/support",
  "/profile",
  "/legal/company",
  "/legal/terms",
  "/legal/privacy",
  "/signin-unavailable",
  "/recharge/return",
  "/this-page-does-not-exist",
];

/** Leaves of a dictionary that are plain strings, by path. */
function strings(obj: unknown, path = "", out = new Map<string, string>()): Map<string, string> {
  if (typeof obj === "string") out.set(path, obj);
  else if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) strings(v, path ? `${path}.${k}` : k, out);
  return out;
}
const EN = strings(DICTIONARIES.en);

/** English interface texts that must not show on a page in `locale` (those it translates differently). */
function englishLeftovers(locale: Locale): string[] {
  const local = strings(DICTIONARIES[locale]);
  const out: string[] = [];
  for (const [path, en] of EN) {
    const text = en.replace(/\{\w+\}/g, "").trim();
    // Short words ("OK", "Play") can be legitimately shared or part of a name; check sentences and labels.
    if (text.length < 14 || !/\s/.test(text)) continue;
    if (local.get(path) === en) continue;
    // A fragment around placeholders: take the longest piece.
    const piece = en.split(/\{\w+\}/).map((s) => s.trim()).sort((a, b) => b.length - a.length)[0] ?? "";
    if (piece.length >= 14) out.push(piece);
  }
  for (const p of SEED_PRODUCTS) for (const s of [p.tagline, p.featuredBlurb]) if (s) out.push(s);
  // Recurring catalog texts (captions, notes, art labels) that the language translates.
  for (const [en, local] of Object.entries(catalogText(locale)?.phrases ?? {})) if (local !== en && en.length >= 8) out.push(en);
  return [...new Set(out)];
}

async function pageText(page: Page) {
  // Visible text plus labels people and screen readers get. Text marked as another language
  // (lang="…") is in that language on purpose: the Terms and Privacy Notice shown in English where
  // they are not translated, the company's registered names in Spanish, language names in the menu.
  return page.evaluate(() => {
    const lang = document.documentElement.lang.split("-")[0];
    const foreign = [...document.body.querySelectorAll<HTMLElement>("[lang]")].filter((el) => el.lang.split("-")[0] !== lang);
    for (const el of foreign) el.dataset.i18nHidden = el.style.display || "-";
    for (const el of foreign) el.style.display = "none";
    const restore = () => {
      for (const el of foreign) el.style.display = el.dataset.i18nHidden === "-" ? "" : el.dataset.i18nHidden!;
    };
    const attrs = [...document.querySelectorAll("[aria-label],[title],[placeholder]")]
      .map((el) => [el.getAttribute("aria-label"), el.getAttribute("title"), el.getAttribute("placeholder")].filter(Boolean).join(" "))
      .join("\n");
    const text = `${document.body.innerText}\n${attrs}\n${document.title}`;
    restore();
    return text;
  });
}

test.describe("languages on every page", () => {
  test.describe.configure({ timeout: 240_000 });

  for (const locale of LOCALES) {
    test(`${locale} (${LOCALE_NAMES[locale]})`, async ({ page, context, baseURL }) => {
      await stubExternalProducts(page);
      await context.addCookies([{ name: "lang", value: locale, url: baseURL! }]);
      const leftovers = locale === "en" ? [] : englishLeftovers(locale);
      const problems: string[] = [];
      // The check is only as good as its list: make sure it really covers the interface.
      if (locale !== "en") expect(leftovers.length).toBeGreaterThan(150);

      for (const path of PAGES) {
        const res = await page.goto(path, { waitUntil: "domcontentloaded" });
        if (new URL(page.url()).origin !== new URL(baseURL!).origin) continue; // e.g. /profile → sign-in at the IdP
        // Not found by design: an unknown address, and the recharge result without a recharge of yours.
        const missing = path.includes("does-not-exist") || path === "/recharge/return";
        expect(res?.status() ?? 0, path).toBe(missing ? 404 : 200);
        await expect(page.locator("html"), path).toHaveAttribute("lang", HTML_LANG[locale]);
        await expect(page.locator("html"), path).toHaveAttribute("dir", dirOf(locale));
        await expect(page.getByTestId("language-menu").first().locator("summary"), path).toContainText(LOCALE_NAMES[locale]);

        const text = await pageText(page);
        // Where the legal documents are not translated, the page says so in the reader's language.
        if ((path === "/legal/terms" || path === "/legal/privacy") && !["en", "es", "it"].includes(locale) && !text.includes(DICTIONARIES[locale].legal.languageNote)) {
          problems.push(`${path}: no language note`);
        }
        const unfilled = text.match(/\{[a-zA-Z]+\}/g);
        if (unfilled) problems.push(`${path}: unfilled ${[...new Set(unfilled)].join(", ")}`);
        for (const bad of ["undefined", "[object Object]", "NaN"]) if (new RegExp(`\\b${bad.replace(/[[\]]/g, "\\$&")}\\b`).test(text)) problems.push(`${path}: "${bad}"`);
        for (const en of leftovers) if (text.includes(en)) problems.push(`${path}: English left: "${en}"`);
      }
      expect(problems, problems.join("\n")).toEqual([]);
    });
  }
});

test("the language menu switches language, keeps the page and remembers the choice", async ({ page }) => {
  await stubExternalProducts(page);
  await page.goto("/games/jellymerge");
  await page.getByTestId("language-menu").first().locator("summary").click();
  await page.getByTestId("language-menu").first().getByRole("link", { name: LOCALE_NAMES.tr }).click();
  await expect(page).toHaveURL(/\/games\/jellymerge$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await page.goto("/support");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");

  // ?lang= works on any link, and a bad value changes nothing.
  await page.goto("/?lang=ar");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.goto("/?lang=xx");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
});

test("without a choice, the browser's language is used", async ({ browser, baseURL }) => {
  // The browser's language setting is what sends Accept-Language.
  for (const [browserLocale, lang] of [
    ["pt-BR", "pt-BR"],
    ["es-MX", "es-419"],
    ["tr-TR", "tr"],
    ["ja-JP", "en"],
  ] as const) {
    const ctx = await browser.newContext({ baseURL, locale: browserLocale });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await ctx.close();
  }
});

test("signed-in profile in every language", async ({ page, context, baseURL }) => {
  await stubExternalProducts(page);
  await signIn(page, "player1");
  for (const locale of LOCALES) {
    await context.addCookies([{ name: "lang", value: locale, url: baseURL! }]);
    await page.goto("/profile");
    await expect(page.locator("html")).toHaveAttribute("lang", HTML_LANG[locale]);
    const text = await pageText(page);
    expect(text.match(/\{[a-zA-Z]+\}/g), locale).toBeNull();
    expect(text, locale).not.toMatch(/\bundefined\b|NaN/);
    expect(text, locale).toContain(DICTIONARIES[locale].profile.profile);
  }
});

test("no sideways scrolling on a phone, in the longest languages and in Arabic", async ({ page, context, baseURL }) => {
  await stubExternalProducts(page);
  await page.setViewportSize({ width: 360, height: 780 });
  for (const locale of ["de", "ru", "ar", "pt"] as const) {
    await context.addCookies([{ name: "lang", value: locale, url: baseURL! }]);
    for (const path of ["/", "/games", "/games/scrapline", "/games/shootyclocks", "/support", "/legal/privacy"]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      // The body clips sideways overflow, so look for text that runs past the screen edge instead.
      const outside = await page.evaluate(() => {
        const w = document.documentElement.clientWidth;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const out: string[] = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement;
          if (!n.textContent?.trim() || !el || el.closest("[aria-hidden=true], .sr-only")) continue;
          // Rows that scroll sideways on purpose (carousels) are fine; what matters is text cut off.
          let scroller = false;
          for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
            const ox = getComputedStyle(a).overflowX;
            if (ox === "auto" || ox === "scroll") { scroller = true; break; }
          }
          if (scroller) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          const r = range.getBoundingClientRect();
          if (r.width && (r.right > w + 1 || r.left < -1)) out.push(n.textContent.trim().slice(0, 60));
        }
        return out;
      });
      expect(outside, `${locale} ${path}`).toEqual([]);
    }
  }
});

test("a recharge, start to finish, in Italian and in Arabic", async ({ page, context, baseURL }) => {
  await signIn(page, "buyer-i18n");
  for (const locale of ["it", "ar"] as const) {
    await context.addCookies([{ name: "lang", value: locale, url: baseURL! }]);
    await page.goto("/games/rfun");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await page.getByTestId("recharge-test-credits-100").click();
    await page.waitForURL(/\/dev\/recharge-sandbox/);
    await page.getByTestId("sandbox-approve").click();
    await page.waitForURL(/\/recharge\/return/);
    await expect(page.getByTestId("recharge-status")).toHaveAttribute("data-status", "succeeded");
    await expect(page.locator("main")).toContainText(DICTIONARIES[locale].rechargeReturn.succeededTitle);
    await page.goto("/profile");
    await expect(page.locator("main")).toContainText(DICTIONARIES[locale].profile.rechargeStatus.succeeded);
    const text = await pageText(page);
    expect(text.match(/\{[a-zA-Z]+\}/g), locale).toBeNull();
  }
});

test("screenshots for a visual check", async ({ page, context, baseURL }) => {
  await stubExternalProducts(page);
  for (const locale of ["ar", "de", "ru", "tr"] as const) {
    await context.addCookies([{ name: "lang", value: locale, url: baseURL! }]);
    for (const [name, path] of [
      ["home", "/"],
      ["game", "/games/jellymerge"],
    ] as const) {
      await page.goto(path);
      await page.screenshot({ path: `test-results/i18n/${locale}-${name}.png`, fullPage: false });
    }
  }
});
