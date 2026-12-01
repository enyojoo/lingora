import { seeded } from "./word-game.ts";

export type CardLike = {
  id: string;
  category?: string;
  level: string;
  sensitivity: string;
  kind: string;
  en: string;
  ru: string;
  starterEn: string;
  starterRu: string;
};

const RANK: Record<string, number> = { A0: 0, A1: 1, A2: 2 };
/** The level a month of the course is working at: months 1-2 beginner, 3-4 elementary, 5-6 upper elementary. */
export const preferredLevel = (month: number) => (month <= 2 ? 0 : month <= 4 ? 1 : 2);

/** Letters-only words, lower-cased. Russian words are cut to a five letter stem so endings do not hide a match. */
export function wordsOf(text: string, ru: boolean): string[] {
  const found = text.toLowerCase().match(/[\p{L}][\p{L}'’-]*/gu) ?? [];
  return found.filter((w) => w.length >= 3).map((w) => (ru && w.length > 5 ? w.slice(0, 5) : w));
}

export type LessonCardInput = {
  cards: readonly CardLike[];
  /** Words (and short phrases) taught in the lesson, in the language being learned. */
  lessonWords: readonly string[];
  /** Words from the lessons just before it: they count a little, so earlier learning keeps coming back. */
  earlierWords: readonly string[];
  month: number;
  target: "en" | "ru";
  /** Card kinds to choose from, for example ["open"] for conversation questions. */
  kinds: readonly string[];
  count?: number;
  /** Same seed, same cards, so both people open the same round. */
  seed: string;
  includeOptional?: boolean;
};

/**
 * Picks conversation cards that suit a lesson: cards that use the lesson's words come first, then cards from
 * the lesson's level, never harder than the course has reached. Words that appear on a fifth of all cards
 * ("you", "what") carry no signal and are ignored.
 */
export function lessonCards(input: LessonCardInput): { ids: string[]; matched: number } {
  const ru = input.target === "ru";
  const count = input.count ?? 8;
  const pick = preferredLevel(input.month);
  const eligible = (limit: number) =>
    input.cards.filter(
      (c) =>
        input.kinds.includes(c.kind) &&
        (input.includeOptional || c.sensitivity === "everyday") &&
        (RANK[c.level] ?? 0) <= limit
    );
  let pool = eligible(pick);
  // Too few cards at this level: allow the next level up rather than showing a thin deck.
  if (pool.length < count) pool = eligible(Math.min(2, pick + 1));
  const tokensOf = (c: CardLike) => new Set(wordsOf(ru ? c.ru + " " + c.starterRu : c.en + " " + c.starterEn, ru));
  const everything = input.cards.map(tokensOf);
  const df = new Map<string, number>();
  for (const set of everything) for (const w of set) df.set(w, (df.get(w) ?? 0) + 1);
  const informative = (w: string) => (df.get(w) ?? 0) <= Math.max(2, input.cards.length * 0.2);
  const lesson = new Set(input.lessonWords.flatMap((w) => wordsOf(w, ru)).filter(informative));
  const earlier = new Set(input.earlierWords.flatMap((w) => wordsOf(w, ru)).filter((w) => informative(w) && !lesson.has(w)));
  const rand = seeded(input.seed);

  const scored = pool
    .map((c) => {
      const tokens = tokensOf(c);
      let hits = 0, back = 0;
      for (const w of tokens) {
        if (lesson.has(w)) hits += 1;
        else if (earlier.has(w)) back += 1;
      }
      const fit = (RANK[c.level] ?? 0) === pick ? 2 : 1;
      return { c, hits, score: hits * 4 + Math.min(back, 2) + fit + rand() * 0.9 };
    })
    .sort((a, b) => b.score - a.score);

  // Keep the deck varied: no more than three cards from one theme.
  const perTheme = new Map<string, number>();
  const chosen: typeof scored = [];
  for (const item of scored) {
    if (chosen.length >= count) break;
    const theme = item.c.category ?? "";
    if ((perTheme.get(theme) ?? 0) >= 3) continue;
    perTheme.set(theme, (perTheme.get(theme) ?? 0) + 1);
    chosen.push(item);
  }
  for (const item of scored) {
    if (chosen.length >= count) break;
    if (!chosen.includes(item)) chosen.push(item);
  }
  return { ids: chosen.map((x) => x.c.id), matched: chosen.filter((x) => x.hits > 0).length };
}
