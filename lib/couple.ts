/** The partner page: how long a couple has been together, birthdays, anniversaries and what comes up next. Pure date maths on "YYYY-MM-DD" days. */

export const STAGES = [
  ["dating", "Dating", "Встречаемся"],
  ["long_distance", "Long distance", "На расстоянии"],
  ["engaged", "Engaged", "Помолвлены"],
  ["married", "Married", "В браке"],
  ["partners", "Life partners", "Партнёры"],
] as const;
export type Stage = (typeof STAGES)[number][0];

export const MILESTONE_KINDS = [
  ["first_date", "First date", "Первое свидание"],
  ["first_kiss", "First kiss", "Первый поцелуй"],
  ["first_trip", "First trip", "Первая поездка"],
  ["met_family", "Met the family", "Знакомство с семьёй"],
  ["moved_in", "Moved in together", "Начали жить вместе"],
  ["engaged", "Engagement", "Помолвка"],
  ["wedding", "Wedding", "Свадьба"],
  ["custom", "Something else", "Другое"],
] as const;
export type MilestoneKind = (typeof MILESTONE_KINDS)[number][0];

export const isMilestoneKind = (k: string): k is MilestoneKind => MILESTONE_KINDS.some((m) => m[0] === k);

/** Words for a stage: a known one in the reader's language, or the couple's own words as written. */
export function stageLabel(stage: string, ru: boolean): string {
  const known = STAGES.find((s) => s[0] === stage);
  return known ? known[ru ? 2 : 1] : stage;
}

/** The name shown for a milestone: its own title when given, else the name of its kind. */
export function milestoneName(m: { kind: string; title: string }, ru: boolean): string {
  if (m.title.trim()) return m.title.trim();
  const known = MILESTONE_KINDS.find((k) => k[0] === m.kind);
  return known ? known[ru ? 2 : 1] : "";
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
export function parseDay(day: string): { y: number; m: number; d: number } | null {
  const hit = DAY.exec(day);
  if (!hit) return null;
  const y = Number(hit[1]), m = Number(hit[2]), d = Number(hit[3]);
  const real = new Date(Date.UTC(y, m - 1, d));
  return real.getUTCFullYear() === y && real.getUTCMonth() === m - 1 && real.getUTCDate() === d ? { y, m, d } : null;
}
const pad = (n: number) => String(n).padStart(2, "0");
export const makeDay = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const serial = (day: string) => {
  const p = parseDay(day);
  return p ? Date.UTC(p.y, p.m - 1, p.d) / 86400000 : NaN;
};
/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => serial(to) - serial(from);

/** A day someone typed: real, and not later than today when `notFuture`. Empty gives null. */
export function cleanDay(value: unknown, today: string, notFuture = false): string | null {
  const day = typeof value === "string" ? value.trim() : "";
  if (!day || !parseDay(day)) return null;
  if (day < "1900-01-01") return null;
  if (notFuture && day > today) return null;
  return day;
}

/** A birthday: month and day, and the year only if the person chose to give it. Feb 29 is allowed. */
export function cleanBirthday(month: unknown, day: unknown, year: unknown): { month: number; day: number; year: number | null } | null {
  const m = Number(month), d = Number(day);
  if (!Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12 || d < 1 || d > daysIn(2000, m)) return null;
  const raw = year === "" || year == null ? null : Number(year);
  const y = raw !== null && Number.isInteger(raw) && raw >= 1900 && raw <= 2100 && (d !== 29 || m !== 2 || daysIn(raw, 2) === 29) ? raw : null;
  return { month: m, day: d, year: y };
}

/** How long two people have been together on `today`: whole years, then months, then days. */
export function togetherFor(start: string, today: string): { years: number; months: number; days: number; total: number } | null {
  const a = parseDay(start), b = parseDay(today);
  if (!a || !b || start > today) return null;
  let months = (b.y - a.y) * 12 + (b.m - a.m);
  // A month is complete only once the day of the month has come round again (month ends count as complete).
  const anchor = (n: number) => {
    const y = a.y + Math.floor((a.m - 1 + n) / 12), m = ((a.m - 1 + n) % 12) + 1;
    return makeDay(y, m, Math.min(a.d, daysIn(y, m)));
  };
  if (anchor(months) > today) months -= 1;
  const days = daysBetween(anchor(months), today);
  return { years: Math.floor(months / 12), months: months % 12, days, total: daysBetween(start, today) };
}

/** The next time a yearly date (month and day) falls, today included. Feb 29 falls on Feb 28 in other years. */
export function nextYearly(month: number, day: number, today: string): string {
  const t = parseDay(today)!;
  const on = (y: number) => makeDay(y, month, Math.min(day, daysIn(y, month)));
  return on(t.y) >= today ? on(t.y) : on(t.y + 1);
}

export type Occasion = {
  kind: "birthday" | "anniversary" | "milestone";
  /** Who a birthday belongs to. */
  whose: "me" | "partner" | null;
  /** The milestone's own name, or the kind of day. */
  label: string;
  on: string;
  inDays: number;
  /** Age turned (only when the year is known) or years together. */
  years: number | null;
};

export type Facts = {
  started_on: string | null;
  milestones: { kind: string; title: string; happened_on: string }[];
  me: { month: number; day: number; year: number | null } | null;
  partner: { month: number; day: number; year: number | null } | null;
};

/** Birthdays, the anniversary of the day they started dating and yearly echoes of milestones, soonest first. */
export function upcoming(facts: Facts, today: string, horizon: number, ru: boolean): Occasion[] {
  const out: Occasion[] = [];
  const add = (kind: Occasion["kind"], whose: Occasion["whose"], label: string, month: number, day: number, since: number | null) => {
    const on = nextYearly(month, day, today);
    const inDays = daysBetween(today, on);
    if (inDays > horizon) return;
    const years = since === null ? null : Number(on.slice(0, 4)) - since;
    if (years !== null && years < 1) return;
    out.push({ kind, whose, label, on, inDays, years });
  };
  if (facts.me) add("birthday", "me", "", facts.me.month, facts.me.day, facts.me.year);
  if (facts.partner) add("birthday", "partner", "", facts.partner.month, facts.partner.day, facts.partner.year);
  const start = facts.started_on && parseDay(facts.started_on);
  if (start) add("anniversary", null, "", start.m, start.d, start.y);
  for (const m of facts.milestones) {
    const p = parseDay(m.happened_on);
    if (p) add("milestone", null, milestoneName(m, ru), p.m, p.d, p.y);
  }
  return out.sort((a, b) => a.inDays - b.inDays || a.kind.localeCompare(b.kind));
}

/** "today", "tomorrow" or "in 12 days". */
export function inDaysLabel(n: number, ru: boolean): string {
  if (n <= 0) return ru ? "сегодня" : "today";
  if (n === 1) return ru ? "завтра" : "tomorrow";
  if (!ru) return `in ${n} days`;
  const last = n % 10, teen = n % 100 >= 11 && n % 100 <= 14;
  return `через ${n} ${teen || last === 0 || last >= 5 ? "дней" : last === 1 ? "день" : "дня"}`;
}

const plural = (n: number, one: string, few: string, many: string) => {
  const last = n % 10, teen = n % 100 >= 11 && n % 100 <= 14;
  return `${n} ${teen || last === 0 || last >= 5 ? many : last === 1 ? one : few}`;
};
/** "2 years, 3 months, 5 days", leaving out the parts that are zero (but never everything). */
export function durationText(d: { years: number; months: number; days: number }, ru: boolean): string {
  const parts: string[] = [];
  if (d.years) parts.push(ru ? plural(d.years, "год", "года", "лет") : `${d.years} ${d.years === 1 ? "year" : "years"}`);
  if (d.months) parts.push(ru ? plural(d.months, "месяц", "месяца", "месяцев") : `${d.months} ${d.months === 1 ? "month" : "months"}`);
  if (d.days || !parts.length) parts.push(ru ? plural(d.days, "день", "дня", "дней") : `${d.days} ${d.days === 1 ? "day" : "days"}`);
  return parts.join(", ");
}

/** A month and day as "12 March" / "12 марта". */
export function monthDay(month: number, day: number, ru: boolean): string {
  return new Date(Date.UTC(2000, month - 1, day)).toLocaleDateString(ru ? "ru-RU" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** A month's own name for a picker: "March" / "март". */
export function monthName(month: number, ru: boolean): string {
  const name = new Date(Date.UTC(2000, month - 1, 1)).toLocaleDateString(ru ? "ru-RU" : "en-GB", { month: "long", timeZone: "UTC" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "1 year", "2 years" / "1 год", "2 года", "5 лет". */
export function yearsText(n: number, ru: boolean): string {
  if (!ru) return `${n} ${n === 1 ? "year" : "years"}`;
  const last = n % 10, teen = n % 100 >= 11 && n % 100 <= 14;
  return `${n} ${teen || last === 0 || last >= 5 ? "лет" : last === 1 ? "год" : "года"}`;
}

/** The most days a month can have in a birthday picker (February allows the 29th). */
export const maxDay = (month: number) => (month >= 1 && month <= 12 ? daysIn(2000, month) : 31);
