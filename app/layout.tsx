import type { Metadata, Viewport } from "next";
import { resolveInterfaceMode } from "../lib/locale-server";
import { htmlLang } from "../lib/locale";
import "./globals.css";
import { ClickFeedback } from "./click-feedback";

export const metadata: Metadata = {
  title: "Lingora",
  description:
    "Learn a language. Discover each other. Учите язык. Узнавайте друг друга.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const mode = await resolveInterfaceMode();
  return (
    <html lang={htmlLang(mode)} data-ui-mode={mode}>
      <body>
        <ClickFeedback />
        {children}
      </body>
    </html>
  );
}