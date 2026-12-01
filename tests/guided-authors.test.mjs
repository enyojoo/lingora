import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("guided-authors manifest covers 72 lessons with required fields", async () => {
  const { guidedAuthors } = await import("../lib/guided-authors.ts");
  const raw = JSON.parse(readFileSync("data/guided-authors.v1.json", "utf8"));
  const course = JSON.parse(readFileSync("data/ru-en.v1.json", "utf8"));
  const parsed = guidedAuthors.parse(raw);
  assert.equal(Object.keys(parsed).length, 72);
  for (const lesson of course.lessons) {
    const entry = parsed[lesson.id];
    assert.ok(entry, lesson.id);
    assert.ok(entry.warmup.recall.task[0].length);
    assert.ok(entry.listening.listen0.task[1].match(/[А-Яа-я]/));
    assert.ok(entry.conversation.length >= 1, lesson.id + " conversation");
    const withCue = entry.conversation.some(
      (c) => c.soloCue || c.partner || c.audio
    );
    assert.ok(withCue, lesson.id + " partner/solo/audio");
    assert.ok(
      !entry.warmup.recall.task[0].startsWith("Recall the English"),
      lesson.id + " authored warmup"
    );
  }
});