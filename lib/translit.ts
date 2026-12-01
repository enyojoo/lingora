const map: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "ye", ё: "yo", ж: "zh", з: "z", и: "ee",
  й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t",
  у: "oo", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y",
  ь: "’", э: "e", ю: "yu", я: "ya",
};
/** Letter-by-letter reading aid for English speakers. It shows spelling, not exact sound. */
export function translit(text: string) {
  return Array.from(text)
    .map((ch) => {
      const lower = ch.toLowerCase();
      const out = map[lower];
      if (out === undefined) return ch;
      return ch === lower ? out : out.charAt(0).toUpperCase() + out.slice(1);
    })
    .join("");
}
