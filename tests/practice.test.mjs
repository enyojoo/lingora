import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  matches,
  memoryTiles,
  nextReview,
  audioFormat,
  voiceLimit,
} from "../lib/study.ts";
import { extraWords } from "../data/enrichment.ts";
const course = JSON.parse(fs.readFileSync("data/ru-en.v1.json"));
const scenes = JSON.parse(fs.readFileSync("data/roleplay.v1.json"));
const cues = JSON.parse(fs.readFileSync("data/exercise-ru.v1.json"));
for (const lesson of course.lessons)
  test(lesson.id + " · " + lesson.title, () => {
    const extra = extraWords[lesson.legacyIndex - 12];
    const words = [
      ...lesson.words,
      ...(extra ? [["", ...extra.slice(0, 2)]] : []),
    ];
    const deck = memoryTiles(words, () => 0.4);
    assert.equal(deck.length, 8);
    for (const tile of deck) {
      assert.equal(deck.filter((x) => matches(tile, x)).length, 1);
      assert.ok(!matches(tile, tile));
    }
    assert.ok(lesson.phrases.length >= 3);
    assert.ok(lesson.dialog.length >= 2);
    assert.equal(lesson.exercise.length, cues[lesson.id].length);
    assert.ok(lesson.cards.every(([en, ru, hint]) => en && ru && hint));
    const [en, ru] = scenes[lesson.id];
    assert.match(en, /[a-z]/i);
    assert.match(ru, /[а-я]/i);
    assert.equal(Object.values(scenes).filter((x) => x[0] === en).length, 1);
  });
test("absolute review intervals across DST and calendar boundaries", () => {
  const start = new Date("2026-03-07T23:30:00-05:00");
  assert.equal(nextReview("again", start), "2026-03-08T04:40:00.000Z");
  assert.equal(nextReview("tomorrow", start), "2026-03-09T04:30:00.000Z");
  assert.equal(nextReview("three", start), "2026-03-11T04:30:00.000Z");
  assert.equal(
    nextReview("week", new Date("2026-12-31T23:30:00Z")),
    "2027-01-07T23:30:00.000Z"
  );
});
test("recorder formats, file signatures and size cap", () => {
  const bytes = new Uint8Array(16);
  bytes.set([26, 69, 223, 163]);
  assert.equal(audioFormat(bytes, "audio/webm;codecs=opus"), "audio/webm");
  assert.equal(audioFormat(bytes, "audio/mp4"), null);
  assert.equal(audioFormat(new Uint8Array(voiceLimit + 1), "audio/webm"), null);
  assert.equal(audioFormat(bytes, "text/html"), null);
});
