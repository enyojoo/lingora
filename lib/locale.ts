import type { Mode } from "./demo";

export const UI_MODE_COOKIE = "lingora-ui-mode";

/** The visitor's most preferred supported language; English when none matches. */
export function modeFromAcceptLanguage(header: string | null): Mode {
  if (!header) return "en";
  const items = header
    .split(",")
    .map((part, i) => {
      const [tag, qPart] = part.trim().split(";q=");
      const q = qPart ? Number(qPart) : 1 - i * 0.001;
      return { tag: tag.toLowerCase(), q: Number.isFinite(q) ? q : 0 };
    })
    .sort((a, b) => b.q - a.q);
  for (const { tag } of items) {
    if (tag.startsWith("ru")) return "ru";
    if (tag.startsWith("en")) return "en";
  }
  return "en";
}

export function parseStoredMode(value: string | undefined): Mode | null {
  return value === "ru" || value === "en" ? value : null;
}

export function htmlLang(mode: Mode) {
  return mode === "en" ? "en" : "ru";
}