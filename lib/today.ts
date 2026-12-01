/** Helpers for the learner's "Today" card. Pure and client-safe. */
export const gameIds = ["dash", "find", "listen", "build", "scramble"] as const;
export type TodayGame = (typeof gameIds)[number];

/** The calendar day (YYYY-MM-DD) of a moment in a time zone. Falls back to UTC for an unknown zone. */
export function dayIn(zone: string, when: Date | string | number = Date.now()) {
  const at = new Date(when);
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/** One game a day, rotating through all of them so a week covers every kind. */
export function gameOfTheDay(day: string): TodayGame {
  const n = Math.floor(Date.parse(day + "T00:00:00Z") / 86400000);
  return gameIds[((n % gameIds.length) + gameIds.length) % gameIds.length];
}

export type TodayWords = { saved: number; due: number; missed: number };
export type WordsStep = "empty" | "due" | "done";
export function wordsStep(w: TodayWords): WordsStep {
  if (w.saved === 0) return "empty";
  return w.due > 0 ? "due" : "done";
}

const flag = (journey: string, day: string) => "lingora-game-" + journey + "-" + day;
/** Remembered on this device only: a finished game round today. */
export function markGamePlayed(journey: string, day = dayIn(Intl.DateTimeFormat().resolvedOptions().timeZone)) {
  try {
    localStorage.setItem(flag(journey, day), "1");
    window.dispatchEvent(new Event("lingora-game"));
  } catch {
    /* storage can be unavailable; the step just stays open */
  }
}
export function gamePlayedToday(journey: string, day = dayIn(Intl.DateTimeFormat().resolvedOptions().timeZone)) {
  try {
    return localStorage.getItem(flag(journey, day)) === "1";
  } catch {
    return false;
  }
}

/** Russian plural of a noun: forms are [1 слово, 2 слова, 5 слов]. */
export function ruPlural(n: number, forms: readonly [string, string, string]) {
  const k = Math.abs(n) % 100;
  const d = k % 10;
  if (k > 10 && k < 20) return forms[2];
  if (d === 1) return forms[0];
  if (d >= 2 && d <= 4) return forms[1];
  return forms[2];
}
