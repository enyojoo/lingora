import type { Metadata, Viewport } from "next";
import { resolveInterfaceMode } from "../lib/locale-server";
import { htmlLang } from "../lib/locale";
import { siteMeta, siteUrl } from "../lib/site-meta";
import "./globals.css";
import { ClickFeedback } from "./click-feedback";
import { OfflineSupport } from "./offline-support";

/**
 * Link preview in the visitor's language: a saved choice, then ?lang=en|ru on the shared link,
 * then Accept-Language. Chat apps fetch previews without a language, so a link shared as
 * /?lang=ru always previews in Russian; a plain link previews in English.
 */
export async function generateMetadata(): Promise<Metadata> {
  const mode = await resolveInterfaceMode();
  const m = siteMeta[mode];
  const other = siteMeta[mode === "en" ? "ru" : "en"];
  const image = [{ url: "/og/" + mode, width: 1200, height: 630, alt: m.alt }];
  return {
    metadataBase: siteUrl(),
    title: { default: "Lingora", template: "%s | Lingora" },
    description: m.description,
    applicationName: "Lingora",
    // Added to the iPhone home screen it opens full screen like an app.
    appleWebApp: { capable: true, title: "Lingora", statusBarStyle: "default" },
    formatDetection: { telephone: false, email: false, address: false },
    icons: { icon: "/icon.svg", apple: "/lingora-192.png" },
    openGraph: {
      type: "website",
      siteName: "Lingora",
      title: m.title,
      description: m.description,
      locale: m.locale,
      alternateLocale: [other.locale],
      images: image,
    },
    twitter: { card: "summary_large_image", title: m.title, description: m.description, images: image },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // The on-screen keyboard shrinks the page instead of covering the field being typed in.
  interactiveWidget: "resizes-content",
  // Colours the browser bar and Android task switcher to match the app.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf5e9" },
    { media: "(prefers-color-scheme: dark)", color: "#14211c" },
  ],
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const mode = await resolveInterfaceMode();
  return (
    <html lang={htmlLang(mode)} data-ui-mode={mode}>
      <body>
        <ClickFeedback />
        <OfflineSupport mode={mode} />
        {children}
      </body>
    </html>
  );
}