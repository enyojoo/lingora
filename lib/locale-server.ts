import "server-only";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import type { Mode } from "./demo";
import {
  modeFromAcceptLanguage,
  parseStoredMode,
  UI_MODE_COOKIE,
} from "./locale";

/** Signed-in profile wins; otherwise cookie; otherwise Accept-Language. */
export async function resolveInterfaceMode(
  profileMode?: string | null
): Promise<Mode> {
  const stored = parseStoredMode(profileMode ?? undefined);
  if (stored) return stored;
  const jar = await cookies();
  const fromCookie = parseStoredMode(jar.get(UI_MODE_COOKIE)?.value);
  if (fromCookie) return fromCookie;
  const h = await headers();
  return modeFromAcceptLanguage(h.get("accept-language"));
}

/**
 * The browser tab title for a signed-in page, in the person's language ("Partner | Lingora"). These pages are
 * private, so search engines are asked to leave them out.
 */
export async function titled(en: string, ru: string): Promise<Metadata> {
  const mode = await resolveInterfaceMode();
  return { title: mode === "ru" ? ru : en, robots: { index: false, follow: false } };
}
