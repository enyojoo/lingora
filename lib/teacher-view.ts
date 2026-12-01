import { dayIn } from "./today.ts";

/** What the database tells a teacher about how their learner is studying. Nothing here is private writing. */
export type LearnerActivity = {
  /** False when the learner chose not to share, or has not joined: the other fields are then empty. */
  shared: boolean;
  joined: boolean;
  recent: string[];
  lastActive: string | null;
  lessonsWeek: number;
  wordsTotal: number;
  wordsDue: number;
  weak: { lesson: string; term: string; lapses: number; mistake: boolean }[];
};

export const emptyActivity: LearnerActivity = {
  shared: false,
  joined: false,
  recent: [],
  lastActive: null,
  lessonsWeek: 0,
  wordsTotal: 0,
  wordsDue: 0,
  weak: [],
};

/** Reads the `learner_activity` result defensively: anything unexpected becomes "no data". */
export function parseActivity(json: unknown): LearnerActivity | null {
  if (!json || typeof json !== "object") return null;
  const j = json as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const weak = Array.isArray(j.weak)
    ? j.weak
        .map((w) => (w && typeof w === "object" ? (w as Record<string, unknown>) : null))
        .filter((w): w is Record<string, unknown> => !!w && typeof w.term === "string" && typeof w.lesson_id === "string")
        .map((w) => ({ lesson: String(w.lesson_id), term: String(w.term), lapses: num(w.lapses), mistake: w.mistake === true }))
    : [];
  return {
    shared: j.shared === true,
    joined: j.joined === true,
    recent: strings(j.recent),
    lastActive: typeof j.last_active === "string" ? j.last_active : null,
    lessonsWeek: num(j.lessons_week),
    wordsTotal: num(j.words_total),
    wordsDue: num(j.words_due),
    weak,
  };
}

/** The last seven calendar days (oldest first, today last) and whether there was any study on each. */
export function weekDots(recent: string[], zone: string, now: Date = new Date()) {
  const active = new Set(recent.map((iso) => dayIn(zone, iso)));
  return Array.from({ length: 7 }, (_, back) => {
    const day = dayIn(zone, new Date(now.getTime() - (6 - back) * 86400000));
    return { day, active: active.has(day) };
  });
}

/** A short, friendly "how long ago" in English or Russian. */
export function agoLabel(iso: string, now: Date, ru: boolean) {
  const minutes = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60000));
  const plural = (n: number, forms: [string, string, string]) => {
    const k = n % 100, d = n % 10;
    return k > 10 && k < 20 ? forms[2] : d === 1 ? forms[0] : d >= 2 && d <= 4 ? forms[1] : forms[2];
  };
  if (minutes < 2) return ru ? "только что" : "just now";
  if (minutes < 60) return ru ? `${minutes} ${plural(minutes, ["минуту", "минуты", "минут"])} назад` : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return ru ? `${hours} ${plural(hours, ["час", "часа", "часов"])} назад` : `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return ru ? "вчера" : "yesterday";
  return ru ? `${days} ${plural(days, ["день", "дня", "дней"])} назад` : `${days} days ago`;
}

export type Attention = { kind: "answers"; count: number } | { kind: "quiet"; days: number } | { kind: "overdue"; count: number };

/** The few things worth a teacher's attention right now, most useful first. */
export function attention(input: { toReview: number; overdue: number; lastActive: string | null; shared: boolean; now: Date }): Attention[] {
  const list: Attention[] = [];
  if (input.toReview > 0) list.push({ kind: "answers", count: input.toReview });
  if (input.overdue > 0) list.push({ kind: "overdue", count: input.overdue });
  if (input.shared && input.lastActive) {
    const days = Math.floor((input.now.getTime() - Date.parse(input.lastActive)) / 86400000);
    if (days >= 3) list.push({ kind: "quiet", days });
  }
  return list;
}
