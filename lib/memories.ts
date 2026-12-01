/** Memories: ordering, grouping into months, date labels and photo layout. Pure, so it can be tested. */
export type MemoryFile = {
  id: string;
  kind: "image" | "audio" | "video";
  position: number;
  width: number | null;
  height: number | null;
};
export type MemoryEntry = {
  id: string;
  owner_id: string;
  title: string;
  body: string;
  shared: boolean;
  /** The day it happened (YYYY-MM-DD), chosen by the person. */
  happened_on: string;
  created_at: string;
  files: MemoryFile[];
};

export const photosOf = (m: Pick<MemoryEntry, "files">) =>
  m.files.filter((f) => f.kind === "image").sort((a, b) => a.position - b.position);
/** Photos and videos together, in the order they were added: what the card's gallery shows. */
export const visualsOf = (m: Pick<MemoryEntry, "files">) =>
  m.files.filter((f) => f.kind !== "audio").sort((a, b) => a.position - b.position);
export const voiceOf = (m: Pick<MemoryEntry, "files">) => m.files.find((f) => f.kind === "audio") ?? null;

/** Newest day first; within a day, the one saved last comes first. */
export function sortEntries<T extends Pick<MemoryEntry, "happened_on" | "created_at">>(entries: readonly T[]): T[] {
  return [...entries].sort(
    (a, b) => b.happened_on.localeCompare(a.happened_on) || b.created_at.localeCompare(a.created_at)
  );
}

export type Filter = "all" | "mine" | "partner" | "private";
export function filterEntries<T extends Pick<MemoryEntry, "owner_id" | "shared">>(entries: readonly T[], filter: Filter, userId: string): T[] {
  switch (filter) {
    case "mine":
      return entries.filter((e) => e.owner_id === userId);
    case "partner":
      return entries.filter((e) => e.owner_id !== userId);
    case "private":
      return entries.filter((e) => e.owner_id === userId && !e.shared);
    default:
      return [...entries];
  }
}

export type MonthGroup<T> = { key: string; items: T[] };
/** Entries (already newest first) grouped by the month they happened in, keeping the order. */
export function groupByMonth<T extends Pick<MemoryEntry, "happened_on">>(entries: readonly T[]): MonthGroup<T>[] {
  const groups: MonthGroup<T>[] = [];
  for (const entry of entries) {
    const key = entry.happened_on.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(entry);
    else groups.push({ key, items: [entry] });
  }
  return groups;
}

const at = (day: string) => new Date(day + "T00:00:00Z");
const dayFormat = (ru: boolean, withYear: boolean) =>
  new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", { weekday: "short", day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });

/** "2026-12" as "December 2026" (or "декабрь 2026"). */
export function monthLabel(key: string, ru: boolean) {
  return new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(at(key + "-01"));
}

/** A day as the timeline shows it: Today, Yesterday, or "Sat 5 Dec" (with the year when it is not this year). */
export function dayLabel(day: string, today: string, ru: boolean) {
  const gap = Math.round((at(today).getTime() - at(day).getTime()) / 86400000);
  if (gap === 0) return ru ? "Сегодня" : "Today";
  if (gap === 1) return ru ? "Вчера" : "Yesterday";
  return dayFormat(ru, day.slice(0, 4) !== today.slice(0, 4)).format(at(day));
}

/** The day number and weekday for the date badge on a card. */
export function dayBadge(day: string, ru: boolean) {
  const d = at(day);
  return {
    day: String(d.getUTCDate()),
    weekday: new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", { weekday: "short", timeZone: "UTC" }).format(d),
  };
}

/** Memories from the same calendar day in an earlier year, with how many years ago. */
export function onThisDay<T extends Pick<MemoryEntry, "happened_on">>(entries: readonly T[], today: string): { entry: T; yearsAgo: number }[] {
  const md = today.slice(5);
  const year = Number(today.slice(0, 4));
  return entries
    .filter((e) => e.happened_on.slice(5) === md && Number(e.happened_on.slice(0, 4)) < year)
    .map((entry) => ({ entry, yearsAgo: year - Number(entry.happened_on.slice(0, 4)) }))
    .sort((a, b) => a.yearsAgo - b.yearsAgo);
}

/** How a set of photos is laid out on a card: one big, two side by side, one big with two small, or a grid of four. */
export function galleryLayout(count: number): { layout: "none" | "one" | "two" | "three" | "four"; shown: number; more: number } {
  if (count <= 0) return { layout: "none", shown: 0, more: 0 };
  if (count === 1) return { layout: "one", shown: 1, more: 0 };
  if (count === 2) return { layout: "two", shown: 2, more: 0 };
  if (count === 3) return { layout: "three", shown: 3, more: 0 };
  return { layout: "four", shown: 4, more: count - 4 };
}

/** A date typed into the form: a real day, not in the future. Falls back to today. */
export function chosenDay(value: string, today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const d = at(value);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return today;
  return value > today ? today : value;
}

export const MAX_FILES = 12;
/** Photos and videos together; one place is kept for the voice note. */
export const MAX_PHOTOS = 11;
export const MAX_VIDEOS = 3;
export const VIDEO_LIMIT = 50 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;

/** The video type of a chosen file, from its own type or else its ending (some phones leave the type empty). */
export function videoTypeOf(file: { name: string; type: string }): (typeof VIDEO_TYPES)[number] | null {
  const given = file.type.split(";")[0].trim().toLowerCase();
  if ((VIDEO_TYPES as readonly string[]).includes(given)) return given as (typeof VIDEO_TYPES)[number];
  if (given && !given.startsWith("video/")) return null;
  const ext = file.name.toLowerCase().split(".").pop();
  return ext === "mp4" || ext === "m4v" ? "video/mp4" : ext === "mov" ? "video/quicktime" : ext === "webm" ? "video/webm" : null;
}

/** Why a file could not be added, in plain words (English, Russian). */
export function refusalText(code: string): [string, string] {
  switch (code) {
    case "limit":
      return ["A memory holds up to 12 photos and videos.", "В одном воспоминании до 12 фото и видео."];
    case "unsupported":
      return ["That file type is not supported.", "Этот тип файла не поддерживается."];
    case "too_large":
      return ["That file is too large.", "Файл слишком большой."];
    case "update":
      return ["The app's database needs its latest update first.", "Базе данных приложения нужно последнее обновление."];
    case "unavailable":
      return ["This memory could not be found. Reload the page and try again.", "Воспоминание не найдено. Обновите страницу и попробуйте снова."];
    case "unreadable":
      return ["This photo could not be read on your phone. Try another one.", "Не удалось прочитать это фото на телефоне. Попробуйте другое."];
    default:
      return ["The server could not store the file. Try again in a moment.", "Сервер не смог сохранить файл. Попробуйте ещё раз чуть позже."];
  }
}
