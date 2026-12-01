/** Calendar maths for the date picker. Days are "YYYY-MM-DD"; weeks start on Monday. */

const pad = (n: number) => String(n).padStart(2, "0");
export const dayOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const at = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const from = (date: Date) => dayOf(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());

export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && from(at(v)) === v;

export function addDays(day: string, n: number): string {
  const date = at(day);
  date.setUTCDate(date.getUTCDate() + n);
  return from(date);
}

/** Moves by whole months, keeping the day of the month where the new month has it (31 Jan + 1 month = 28 Feb). */
export function addMonths(day: string, n: number): string {
  const date = at(day);
  const want = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + n);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(want, last));
  return from(date);
}

/** Six weeks of days to draw a month: the days around it are marked so they can be dimmed. */
export function monthGrid(year: number, month: number): { day: string; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = addDays(dayOf(year, month, 1), -lead);
  return Array.from({ length: 42 }, (_, i) => {
    const day = addDays(start, i);
    return { day, inMonth: Number(day.slice(5, 7)) === month };
  });
}

/** Keeps a day inside [min, max] (either may be absent). */
export const clampDay = (day: string, min?: string, max?: string) => (min && day < min ? min : max && day > max ? max : day);
