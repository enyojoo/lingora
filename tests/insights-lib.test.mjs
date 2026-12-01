import assert from "node:assert/strict";
import test from "node:test";
import { loveKeys, loveQuiz, scoreLove, scorePersonality, personalityItems, tagsFor, levelOf } from "../lib/insights.ts";
import { ideas, phrases, suggestIdeas, phraseFor, weekOf } from "../lib/care.ts";

test("the love language quiz is balanced and original", () => {
  const quiz = loveQuiz();
  assert.equal(quiz.length, 20);
  const counts = Object.fromEntries(loveKeys.map((k) => [k, 0]));
  const pairs = {};
  const texts = new Set();
  for (const q of quiz) {
    counts[q.a.key]++; counts[q.b.key]++;
    const pair = [q.a.key, q.b.key].sort().join("+");
    pairs[pair] = (pairs[pair] ?? 0) + 1;
    texts.add(q.a.text[0]); texts.add(q.b.text[0]);
    assert.notEqual(q.a.key, q.b.key);
    assert.ok(/[А-Яа-яЁё]/.test(q.a.text[1]) && /[A-Za-z]/.test(q.a.text[0]));
  }
  assert.ok(Object.values(counts).every((n) => n === 8));
  assert.equal(Object.keys(pairs).length, 10);
  assert.ok(Object.values(pairs).every((n) => n === 2));
  assert.equal(texts.size, 40);
});

test("love language scoring ranks by wins and breaks ties head to head", () => {
  const quiz = loveQuiz();
  const preferring = (order) => quiz.map((q) => (order.indexOf(q.a.key) < order.indexOf(q.b.key) ? 0 : 1));
  for (const order of [["touch", "time", "words", "service", "gifts"], ["gifts", "service", "words", "time", "touch"]])
    assert.deepEqual(scoreLove(preferring(order)), order);
  assert.equal(scoreLove(quiz.map(() => 0)).length, 5);
  assert.deepEqual([...scoreLove(quiz.map(() => 1))].sort(), [...loveKeys].sort());
});

test("personality scoring handles reverse items and maps to 0..100", () => {
  assert.equal(personalityItems.length, 20);
  const neutral = scorePersonality(personalityItems.map(() => 3));
  assert.deepEqual(Object.values(neutral), [50, 50, 50, 50, 50]);
  const high = scorePersonality(personalityItems.map((i) => (i.reverse ? 1 : 5)));
  assert.deepEqual(Object.values(high), [100, 100, 100, 100, 100]);
  const low = scorePersonality(personalityItems.map((i) => (i.reverse ? 5 : 1)));
  assert.deepEqual(Object.values(low), [0, 0, 0, 0, 0]);
  assert.equal(levelOf(30), 0); assert.equal(levelOf(50), 1); assert.equal(levelOf(80), 2);
  assert.deepEqual(tagsFor({ e: 20, a: 80, c: 70, s: 70, o: 10 }).sort(), ["gentle", "quiet", "reassure", "reliable"]);
  assert.deepEqual(tagsFor(null), []);
});

test("care library is complete and plain", () => {
  assert.equal(ideas.length, 60);
  assert.equal(phrases.length, 30);
  for (const k of loveKeys) assert.equal(ideas.filter((i) => i.language === k).length, 12);
  assert.ok(![...ideas, ...phrases].some((x) => /[—–]/.test(x.en + x.ru)));
});

test("suggestions follow the partner's ranking, respect personality and feedback, and are stable per week", () => {
  const week = 202649;
  const base = { partnerLove: ["touch", "time", "words", "service", "gifts"], partnerTags: [], week, seed: "pair" };
  const a = suggestIdeas(base);
  assert.equal(a.length, 3);
  assert.ok(a.some((s) => s.idea.language === "touch"), "top language appears");
  assert.ok(a.some((s) => s.idea.effort === "quick"), "always something quick");
  assert.deepEqual(suggestIdeas(base).map((s) => s.idea.id), a.map((s) => s.idea.id)); // same for both partners
  assert.notDeepEqual(suggestIdeas({ ...base, week: week + 1 }).map((s) => s.idea.id), a.map((s) => s.idea.id));
  // Skipped ideas never return; done ideas wait until last.
  const skipped = suggestIdeas({ ...base, skipped: a.map((s) => s.idea.id) });
  assert.ok(skipped.every((s) => !a.some((x) => x.idea.id === s.idea.id)));
  // A quiet partner is not handed ideas that avoid quiet.
  const quiet = suggestIdeas({ ...base, partnerLove: ["time", "touch", "words", "service", "gifts"], partnerTags: ["quiet"], count: 6 });
  assert.ok(quiet.every((s) => !(s.idea.avoid ?? []).includes("quiet")));
  // Unknown preferences still give a balanced set.
  assert.equal(suggestIdeas({ partnerLove: null, partnerTags: [], week, seed: "x" }).length, 3);
  const phrase = phraseFor("words", week, "pair");
  assert.ok(phrase && phrase.language === "words");
  assert.ok(weekOf(new Date("2026-12-01")) > 202600);
});
