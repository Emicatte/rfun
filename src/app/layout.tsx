import "@fontsource-variable/onest/wght.css";
import "@fontsource-variable/noto-sans-arabic/wght.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { I18nProvider } from "@/i18n/client";
import { HTML_LANG } from "@/i18n/config";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { d, t } = await getI18n();
  return {
    title: { default: t(d.meta.titleDefault), template: t("%s · {brand}") },
    description: d.meta.description,
    metadataBase: new URL(process.env.APP_ORIGIN || "http://localhost:3000"),
  };
}

export const viewport: Viewport = { themeColor: "#f7f6f2", colorScheme: "light" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, dir, d } = await getI18n();
  return (
    <html lang={HTML_LANG[locale]} dir={dir}>
      <body className="flex flex-col">
        <I18nProvider locale={locale} dict={d}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-3 focus:z-[60] focus:rounded-[10px] focus:bg-ink focus:px-4 focus:py-2.5 focus:text-white"
          >
            {d.common.skipToContent}
          </a>
          <Suspense fallback={<div className="h-16 border-b border-line bg-bg" />}>
            <SiteHeader />
          </Suspense>
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </I18nProvider>
      </body>
    </html>
  );
}
