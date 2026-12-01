import { dayIn } from "./today.ts";

export type HomeworkSummaryItem = {
  due_on?: string | null;
  submissions?: { withdrawn: boolean; teacher_feedback: unknown | null } | null;
};

const answered = (item: HomeworkSummaryItem) => Boolean(item.submissions && !item.submissions.withdrawn);

/** Tasks the learner still has to do, how many are late, and the nearest due date. */
export function learnerHomework(items: HomeworkSummaryItem[], today: string) {
  const todo = items.filter((i) => !answered(i));
  const dates = todo.map((i) => i.due_on).filter((d): d is string => Boolean(d)).sort();
  return { todo: todo.length, overdue: dates.filter((d) => d < today).length, nextDue: dates[0] ?? null };
}

/** Answers a teacher has not replied to yet, and tasks that are late and still unanswered. */
export function teacherHomework(items: HomeworkSummaryItem[], today: string) {
  const toReview = items.filter((i) => answered(i) && !i.submissions?.teacher_feedback).length;
  const overdue = items.filter((i) => !answered(i) && i.due_on && i.due_on < today).length;
  return { toReview, overdue };
}

const days = (a: string, b: string) => Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);

/** "Due today", "Due tomorrow", "Due Fri 5 Dec" or "Overdue by 2 days". Returns the tone too, for styling. */
export function dueLabel(due: string, today: string, ru: boolean): { text: string; late: boolean } {
  const left = days(due, today);
  if (left < 0) {
    const n = -left;
    const plural = n === 1 ? "день" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "дня" : "дней";
    return { text: ru ? `Просрочено на ${n} ${plural}` : `Overdue by ${n} ${n === 1 ? "day" : "days"}`, late: true };
  }
  if (left === 0) return { text: ru ? "Сдать сегодня" : "Due today", late: false };
  if (left === 1) return { text: ru ? "Сдать завтра" : "Due tomorrow", late: false };
  const when = new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(due + "T00:00:00Z"));
  return { text: (ru ? "Сдать до " : "Due ") + when, late: false };
}

/** Accepts a date typed into the form only when it is a real day that is not already in the past. */
export function parseDue(value: string, now: Date, zone: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const at = new Date(value + "T00:00:00Z");
  if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== value) return null;
  // A day earlier than today anywhere on Earth is refused; the person's own "today" is allowed.
  return value >= dayIn(zone, now) ? value : null;
}
