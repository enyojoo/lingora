import test from "node:test";
import assert from "node:assert/strict";
import { togetherFor, nextYearly, cleanBirthday, cleanDay, upcoming, inDaysLabel, durationText, stageLabel, milestoneName, daysBetween, maxDay } from "../lib/couple.ts";

test("time together counts whole years, months, then days", () => {
  assert.deepEqual(togetherFor("2024-09-01", "2026-12-06"), { years: 2, months: 3, days: 5, total: 826 });
  assert.deepEqual(togetherFor("2026-12-06", "2026-12-06"), { years: 0, months: 0, days: 0, total: 0 });
  assert.equal(togetherFor("2027-01-01", "2026-12-06"), null);
});
test("a start on the 31st completes months at month end", () => {
  assert.deepEqual(togetherFor("2026-01-31", "2026-02-28"), { years: 0, months: 1, days: 0, total: 28 });
  assert.deepEqual(togetherFor("2026-01-31", "2026-03-30"), { years: 0, months: 1, days: 30, total: 58 });
});
test("next yearly date is today, later this year, or next year; Feb 29 uses Feb 28 off leap years", () => {
  assert.equal(nextYearly(12, 2, "2026-12-02"), "2026-12-02");
  assert.equal(nextYearly(3, 12, "2026-12-02"), "2027-03-12");
  assert.equal(nextYearly(12, 25, "2026-12-02"), "2026-12-25");
  assert.equal(nextYearly(2, 29, "2026-12-02"), "2027-02-28");
  assert.equal(nextYearly(2, 29, "2027-12-02"), "2028-02-29");
});
test("birthday needs a real day; the year is optional and checked", () => {
  assert.deepEqual(cleanBirthday("3", "12", ""), { month: 3, day: 12, year: null });
  assert.deepEqual(cleanBirthday(3, 12, 1994), { month: 3, day: 12, year: 1994 });
  assert.equal(cleanBirthday(2, 30, ""), null);
  assert.equal(cleanBirthday(13, 1, ""), null);
  assert.deepEqual(cleanBirthday(3, 12, 1800), { month: 3, day: 12, year: null });
  assert.deepEqual(cleanBirthday(2, 29, 2001), { month: 2, day: 29, year: null });
  assert.deepEqual(cleanBirthday(2, 29, 2000), { month: 2, day: 29, year: 2000 });
});
test("typed days must be real and, when asked, not in the future", () => {
  assert.equal(cleanDay("2026-02-30", "2026-12-02"), null);
  assert.equal(cleanDay("", "2026-12-02"), null);
  assert.equal(cleanDay("2027-01-01", "2026-12-02", true), null);
  assert.equal(cleanDay("2027-01-01", "2026-12-02"), "2027-01-01");
  assert.equal(cleanDay("1800-01-01", "2026-12-02"), null);
});
test("coming up lists birthdays, the anniversary and milestones inside the window, soonest first", () => {
  const facts = {
    started_on: "2024-12-20",
    milestones: [{ kind: "first_trip", title: "", happened_on: "2025-12-04" }, { kind: "custom", title: "Cat day", happened_on: "2026-03-01" }],
    me: { month: 12, day: 2, year: 1990 },
    partner: { month: 12, day: 14, year: null },
  };
  const list = upcoming(facts, "2026-12-02", 30, false);
  assert.deepEqual(list.map((o) => [o.kind, o.whose, o.inDays, o.years, o.label]), [
    ["birthday", "me", 0, 36, ""],
    ["milestone", null, 2, 1, "First trip"],
    ["birthday", "partner", 12, null, ""],
    ["anniversary", null, 18, 2, ""],
  ]);
});
test("an event from this year is not an anniversary yet", () => {
  const facts = { started_on: "2026-12-10", milestones: [], me: null, partner: null };
  assert.deepEqual(upcoming(facts, "2026-12-02", 30, false), []);
});
test("labels in both languages", () => {
  assert.equal(inDaysLabel(0, false), "today");
  assert.equal(inDaysLabel(12, false), "in 12 days");
  assert.equal(inDaysLabel(1, true), "завтра");
  assert.equal(inDaysLabel(2, true), "через 2 дня");
  assert.equal(inDaysLabel(5, true), "через 5 дней");
  assert.equal(inDaysLabel(21, true), "через 21 день");
  assert.equal(inDaysLabel(12, true), "через 12 дней");
  assert.equal(durationText({ years: 2, months: 3, days: 5 }, false), "2 years, 3 months, 5 days");
  assert.equal(durationText({ years: 1, months: 0, days: 0 }, false), "1 year");
  assert.equal(durationText({ years: 0, months: 0, days: 0 }, false), "0 days");
  assert.equal(durationText({ years: 2, months: 3, days: 5 }, true), "2 года, 3 месяца, 5 дней");
  assert.equal(stageLabel("engaged", true), "Помолвлены");
  assert.equal(stageLabel("it's complicated", true), "it's complicated");
  assert.equal(milestoneName({ kind: "moved_in", title: "" }, false), "Moved in together");
  assert.equal(milestoneName({ kind: "moved_in", title: "Our flat" }, true), "Our flat");
  assert.equal(daysBetween("2026-12-01", "2026-12-03"), 2);
});

test("a birthday picker offers only days the month has", () => {
  assert.equal(maxDay(2), 29);
  assert.equal(maxDay(4), 30);
  assert.equal(maxDay(12), 31);
  assert.equal(maxDay(0), 31);
});
