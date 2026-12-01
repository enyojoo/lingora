import "server-only";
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