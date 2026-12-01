import type { Mode } from "./demo";

export const UI_MODE_COOKIE = "lingora-ui-mode";

export function modeFromAcceptLanguage(header: string | null): Mode {
  if (!header) return "ru";
  const items = header
    .split(",")
    .map((part, i) => {
      const [tag, qPart] = part.trim().split(";q=");
      const q = qPart ? Number(qPart) : 1 - i * 0.001;
      return { tag: tag.toLowerCase(), q: Number.isFinite(q) ? q : 0 };
    })
    .sort((a, b) => b.q - a.q);
  let ru = 0;
  let en = 0;
  for (const { tag } of items) {
    if (tag.startsWith("ru")) ru += 1;
    if (tag.startsWith("en")) en += 1;
  }
  if (ru && en) return "both";
  if (en && !ru) return "en";
  return "ru";
}

export function parseStoredMode(value: string | undefined): Mode | null {
  return value === "ru" || value === "en" || value === "both" ? value : null;
}

export function htmlLang(mode: Mode) {
  return mode === "en" ? "en" : "ru";
}