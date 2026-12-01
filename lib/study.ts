export const ratings = ["again", "tomorrow", "three", "week"] as const;
export type Rating = (typeof ratings)[number];
const minutes: Record<Rating, number> = {
  again: 10,
  tomorrow: 1440,
  three: 4320,
  week: 10080,
};
export function nextReview(rating: Rating, now: Date) {
  return new Date(now.getTime() + minutes[rating] * 60000).toISOString();
}

/**
 * Review gaps in days. A word sits on one step: a new word at step 0, moving up when it is recalled and
 * dropping to the start when it is forgotten. A missed word therefore comes back soon and has to earn
 * its long gaps again; a word that keeps being recalled is seen less and less often.
 */
export const gaps = [1, 3, 7, 14, 30, 60, 120] as const;
const top = gaps.length - 1;
export type WordState = { streak: number; lapses: number };
export const newWord: WordState = { streak: 0, lapses: 0 };

/** How a rating moves a word, and when it is due next. */
export function scheduleReview(word: WordState, rating: Rating, now: Date): WordState & { due_at: string } {
  const step = Math.max(0, Math.min(top, Math.trunc(word.streak) || 0));
  if (rating === "again")
    return { streak: 0, lapses: word.lapses + 1, due_at: nextReview("again", now) };
  const level = rating === "tomorrow" ? step : Math.min(top, step + (rating === "three" ? 1 : 2));
  return { streak: level, lapses: word.lapses, due_at: new Date(now.getTime() + gaps[level] * 86400000).toISOString() };
}

/** The gap each button would give this word right now, in days (0 means ten minutes), for the button labels. */
export function previewGaps(word: WordState): Record<Rating, number> {
  const step = Math.max(0, Math.min(top, Math.trunc(word.streak) || 0));
  return { again: 0, tomorrow: gaps[step], three: gaps[Math.min(top, step + 1)], week: gaps[Math.min(top, step + 2)] };
}

/** A word that was missed in a game or a match is brought back in ten minutes, and loses a step. */
export function afterMistake(word: WordState | null, now: Date, due?: string): WordState & { due_at: string } {
  const soon = nextReview("again", now);
  const keep = due && Date.parse(due) < Date.parse(soon) ? due : soon;
  return { streak: Math.max(0, (word?.streak ?? 0) - 1), lapses: word?.lapses ?? 0, due_at: keep };
}

/** "10 min", "1 day", "3 days", "2 weeks", "1 month" for a gap in days (0 = ten minutes). */
export function gapLabel(days: number, ru: boolean) {
  if (days === 0) return ru ? "10 мин" : "10 min";
  if (days < 14) return ru ? days + (days === 1 ? " день" : days < 5 ? " дня" : " дней") : days + (days === 1 ? " day" : " days");
  if (days < 60) {
    const w = Math.round(days / 7);
    return days < 30 ? (ru ? w + " нед." : w + " weeks") : ru ? "1 мес." : "1 month";
  }
  const m = Math.round(days / 30);
  return ru ? m + " мес." : m + " months";
}
export type Tile = { pair: number; side: "en" | "ru"; text: string };
export function memoryTiles(
  words: readonly (readonly string[])[],
  random = Math.random
) {
  const tiles: Tile[] = [];
  const english = new Set<string>(),
    russian = new Set<string>();
  for (const [, en, ru] of words) {
    if (english.has(en) || russian.has(ru)) continue;
    const pair = tiles.length / 2;
    tiles.push({ pair, side: "en", text: en }, { pair, side: "ru", text: ru });
    english.add(en);
    russian.add(ru);
    if (tiles.length === 8) break;
  }
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles;
}
export function matches(left: Tile, right: Tile) {
  return left.pair === right.pair && left.side !== right.side;
}
export const assignedSteps = [
  "words",
  "listening",
  "practice",
  "dialogue",
  "conversation",
] as const;
export const assignmentLabels = [
  ["Vocabulary", "Словарь"],
  ["Listening", "Аудирование"],
  ["Sentence practice", "Практика фраз"],
  ["Role-play", "Диалог по ролям"],
  ["Conversation cards", "Разговорные карточки"],
] as const;
export const voiceLimit = 4 * 1024 * 1024;
export function audioFormat(bytes: Uint8Array, mime: string) {
  const type = mime.split(";")[0].trim();
  if (bytes.length < 12 || bytes.length > voiceLimit) return null;
  const ascii = (i: number, n: number) =>
    String.fromCharCode(...bytes.slice(i, i + n));
  if (
    type === "audio/webm" &&
    bytes[0] === 26 &&
    bytes[1] === 69 &&
    bytes[2] === 223 &&
    bytes[3] === 163
  )
    return type;
  if (type === "audio/ogg" && ascii(0, 4) === "OggS") return type;
  if (type === "audio/mp4" && ascii(4, 4) === "ftyp") return type;
  return null;
}
