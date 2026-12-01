import assert from "node:assert/strict";
import test from "node:test";
import { parseActivity, weekDots, agoLabel, attention } from "../lib/teacher-view.ts";
import { learnerHomework, teacherHomework, dueLabel, parseDue } from "../lib/homework-view.ts";

const now = new Date("2026-12-05T12:00:00Z");

test("the teacher summary is read defensively", () => {
  assert.equal(parseActivity(null), null);
  assert.equal(parseActivity("x"), null);
  const a = parseActivity({
    shared: true, joined: true, recent: ["2026-12-05T08:00:00Z", 5, null], last_active: "2026-12-05T08:00:00Z",
    lessons_week: 3, words_total: 20, words_due: "many",
    weak: [{ lesson_id: "ru-en-001", term: "Hello", lapses: 2, mistake: true }, { term: "no lesson" }, "junk"],
  });
  assert.deepEqual(a.recent, ["2026-12-05T08:00:00Z"]);
  assert.equal(a.lessonsWeek, 3);
  assert.equal(a.wordsDue, 0);
  assert.deepEqual(a.weak, [{ lesson: "ru-en-001", term: "Hello", lapses: 2, mistake: true }]);
  assert.equal(parseActivity({ shared: false }).shared, false);
});

test("the week strip marks the days with study, ending today, in the teacher's own time zone", () => {
  const dots = weekDots(["2026-12-05T08:00:00Z", "2026-12-03T22:30:00Z", "2026-11-20T10:00:00Z"], "UTC", now);
  assert.equal(dots.length, 7);
  assert.equal(dots.at(-1).day, "2026-12-05");
  assert.equal(dots[0].day, "2026-11-29");
  assert.deepEqual(dots.filter((d) => d.active).map((d) => d.day), ["2026-12-03", "2026-12-05"]);
  // 22:30 UTC is already the next day in Moscow
  const moscow = weekDots(["2026-12-03T22:30:00Z"], "Europe/Moscow", now);
  assert.ok(moscow.find((d) => d.day === "2026-12-04").active);
});

test("how long ago, in both languages", () => {
  const ago = (ms, ru) => agoLabel(new Date(now.getTime() - ms).toISOString(), now, ru);
  assert.equal(ago(30000, false), "just now");
  assert.equal(ago(5 * 60000, false), "5 min ago");
  assert.equal(ago(3 * 3600000, false), "3 hours ago");
  assert.equal(ago(1 * 3600000, false), "1 hour ago");
  assert.equal(ago(30 * 3600000, false), "yesterday");
  assert.equal(ago(4 * 86400000, false), "4 days ago");
  assert.equal(ago(2 * 3600000, true), "2 часа назад");
  assert.equal(ago(5 * 3600000, true), "5 часов назад");
  assert.equal(ago(21 * 60000, true), "21 минуту назад");
  assert.equal(ago(5 * 86400000, true), "5 дней назад");
});

test("what deserves a teacher's attention", () => {
  const quiet = new Date(now.getTime() - 4 * 86400000).toISOString();
  assert.deepEqual(attention({ toReview: 2, overdue: 1, lastActive: quiet, shared: true, now }), [
    { kind: "answers", count: 2 }, { kind: "overdue", count: 1 }, { kind: "quiet", days: 4 },
  ]);
  // private study activity is never hinted at
  assert.deepEqual(attention({ toReview: 0, overdue: 0, lastActive: quiet, shared: false, now }), []);
  assert.deepEqual(attention({ toReview: 0, overdue: 0, lastActive: now.toISOString(), shared: true, now }), []);
});

test("homework counts for each role", () => {
  const items = [
    { due_on: "2026-12-04", submissions: null },
    { due_on: "2026-12-09", submissions: { withdrawn: true, teacher_feedback: null } },
    { due_on: null, submissions: { withdrawn: false, teacher_feedback: null } },
    { due_on: "2026-12-01", submissions: { withdrawn: false, teacher_feedback: { body: "good" } } },
  ];
  assert.deepEqual(learnerHomework(items, "2026-12-05"), { todo: 2, overdue: 1, nextDue: "2026-12-04" });
  assert.deepEqual(teacherHomework(items, "2026-12-05"), { toReview: 1, overdue: 1 });
  assert.deepEqual(learnerHomework([], "2026-12-05"), { todo: 0, overdue: 0, nextDue: null });
});

test("due labels", () => {
  assert.deepEqual(dueLabel("2026-12-05", "2026-12-05", false), { text: "Due today", late: false });
  assert.deepEqual(dueLabel("2026-12-06", "2026-12-05", false), { text: "Due tomorrow", late: false });
  assert.equal(dueLabel("2026-12-03", "2026-12-05", false).text, "Overdue by 2 days");
  assert.equal(dueLabel("2026-12-03", "2026-12-05", false).late, true);
  assert.equal(dueLabel("2026-12-02", "2026-12-05", true).text, "Просрочено на 3 дня");
  assert.equal(dueLabel("2026-12-09", "2026-12-05", false).text, "Due Wed 9 Dec");
  assert.equal(dueLabel("2026-12-05", "2026-12-05", true).text, "Сдать сегодня");
});

test("a due date typed into the form must be a real day that is not in the past", () => {
  assert.equal(parseDue("2026-12-05", now, "UTC"), "2026-12-05");
  assert.equal(parseDue("2026-12-20", now, "UTC"), "2026-12-20");
  assert.equal(parseDue("2026-12-04", now, "UTC"), null);
  assert.equal(parseDue("2026-02-30", now, "UTC"), null);
  assert.equal(parseDue("tomorrow", now, "UTC"), null);
  assert.equal(parseDue("", now, "UTC"), null);
});
