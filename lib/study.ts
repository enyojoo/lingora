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
