import assert from "node:assert/strict";
import test from "node:test";
import { scheduleReview, previewGaps, afterMistake, gapLabel, gaps, newWord, nextReview } from "../lib/study.ts";

const now = new Date("2026-12-01T10:00:00Z");
const days = (iso) => Math.round((Date.parse(iso) - now.getTime()) / 86400000);

test("a new word behaves as before: again 10 minutes, hard 1 day, good 3 days, easy 7 days", () => {
  assert.equal(scheduleReview(newWord, "again", now).due_at, nextReview("again", now));
  assert.equal(days(scheduleReview(newWord, "tomorrow", now).due_at), 1);
  assert.equal(days(scheduleReview(newWord, "three", now).due_at), 3);
  assert.equal(days(scheduleReview(newWord, "week", now).due_at), 7);
});

test("a word that keeps being recalled is seen less and less often", () => {
  let word = newWord;
  const seen = [];
  for (let i = 0; i < 6; i++) {
    const next = scheduleReview(word, "three", now);
    seen.push(days(next.due_at));
    word = { streak: next.streak, lapses: next.lapses };
  }
  assert.deepEqual(seen, [3, 7, 14, 30, 60, 120]);
  // and it never goes past the longest gap
  assert.equal(days(scheduleReview({ streak: 6, lapses: 0 }, "week", now).due_at), gaps.at(-1));
});

test("forgetting a word brings it back in ten minutes and it has to earn its long gaps again", () => {
  const lost = scheduleReview({ streak: 4, lapses: 1 }, "again", now);
  assert.equal(lost.streak, 0);
  assert.equal(lost.lapses, 2);
  assert.equal(lost.due_at, nextReview("again", now));
  assert.equal(days(scheduleReview(lost, "three", now).due_at), 3);
});

test("hard repeats the current gap without moving up", () => {
  const hard = scheduleReview({ streak: 3, lapses: 0 }, "tomorrow", now);
  assert.equal(hard.streak, 3);
  assert.equal(days(hard.due_at), 14);
});

test("the buttons preview what each rating will do for this word", () => {
  assert.deepEqual(previewGaps(newWord), { again: 0, tomorrow: 1, three: 3, week: 7 });
  assert.deepEqual(previewGaps({ streak: 2, lapses: 0 }), { again: 0, tomorrow: 7, three: 14, week: 30 });
  assert.deepEqual(previewGaps({ streak: 6, lapses: 3 }), { again: 0, tomorrow: 120, three: 120, week: 120 });
  assert.deepEqual(previewGaps({ streak: -4, lapses: 0 }), { again: 0, tomorrow: 1, three: 3, week: 7 });
});

test("a mistake in a game or match brings the word back soon and costs one step, never pushing it later", () => {
  const soon = nextReview("again", now);
  const fresh = afterMistake(null, now);
  assert.equal(fresh.due_at, soon);
  assert.equal(fresh.streak, 0);
  const known = afterMistake({ streak: 3, lapses: 1 }, now, new Date(now.getTime() + 14 * 86400000).toISOString());
  assert.equal(known.streak, 2);
  assert.equal(known.lapses, 1);
  assert.equal(known.due_at, soon);
  // already due earlier than ten minutes: keep the earlier time
  const earlier = new Date(now.getTime() + 60000).toISOString();
  assert.equal(afterMistake({ streak: 1, lapses: 0 }, now, earlier).due_at, earlier);
});

test("gap labels read naturally in both languages", () => {
  assert.equal(gapLabel(0, false), "10 min");
  assert.equal(gapLabel(1, false), "1 day");
  assert.equal(gapLabel(3, false), "3 days");
  assert.equal(gapLabel(14, false), "2 weeks");
  assert.equal(gapLabel(30, false), "1 month");
  assert.equal(gapLabel(120, false), "4 months");
  assert.equal(gapLabel(1, true), "1 день");
  assert.equal(gapLabel(3, true), "3 дня");
  assert.equal(gapLabel(7, true), "7 дней");
});
