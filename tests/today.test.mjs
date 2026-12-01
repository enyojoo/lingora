import assert from "node:assert/strict";
import test from "node:test";
import { dayIn, gameOfTheDay, gameIds, wordsStep, ruPlural } from "../lib/today.ts";

test("the day depends on the person's time zone", () => {
  const moment = "2026-12-01T22:30:00Z";
  assert.equal(dayIn("UTC", moment), "2026-12-01");
  assert.equal(dayIn("Europe/Moscow", moment), "2026-12-02");
  assert.equal(dayIn("America/Los_Angeles", moment), "2026-12-01");
  assert.equal(dayIn("Not/AZone", moment), "2026-12-01");
});

test("one game a day, and a week covers every game", () => {
  const week = Array.from({ length: 5 }, (_, i) => gameOfTheDay("2026-12-0" + (1 + i)));
  assert.deepEqual([...new Set(week)].sort(), [...gameIds].sort());
  assert.equal(gameOfTheDay("2026-12-01"), gameOfTheDay("2026-12-01"));
  assert.notEqual(gameOfTheDay("2026-12-01"), gameOfTheDay("2026-12-02"));
});

test("the words step reads the review queue", () => {
  assert.equal(wordsStep({ saved: 0, due: 0, missed: 0 }), "empty");
  assert.equal(wordsStep({ saved: 12, due: 4, missed: 1 }), "due");
  assert.equal(wordsStep({ saved: 12, due: 0, missed: 0 }), "done");
});

test("Russian plurals", () => {
  const f = ["слово", "слова", "слов"];
  assert.deepEqual([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map((n) => ruPlural(n, f)), ["слово", "слова", "слова", "слов", "слов", "слов", "слов", "слово", "слова", "слов", "слово", "слов"]);
});
