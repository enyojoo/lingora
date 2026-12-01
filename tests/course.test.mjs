import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { curriculum } from "../lib/schema.ts";
import { readDemo, translator } from "../lib/demo.ts";
const course = JSON.parse(fs.readFileSync("data/ru-en.v1.json"));
test("all 72 bilingual lessons have stable identities and correctly grouped activities", () => {
  curriculum.parse(course);
  assert.equal(new Set(course.lessons.map((l) => l.title)).size, 72);
});
test("missing translation and moved legacy identifiers fail validation", () => {
  const changed = structuredClone(course);
  changed.lessons[8].words[0][2] = "";
  assert.equal(curriculum.safeParse(changed).success, false);
  assert.equal(
    curriculum.safeParse({ ...course, lessons: [...course.lessons].reverse() })
      .success,
    false
  );
});
test("source documents retain original checksums", () => {
  for (const [file, expected] of Object.entries({
    "english-together-complete":
      "b4efbf3897545c12a04c6eb7958c270ff505b512555a25a8bb30d8a4555fe238",
    "english-together":
      "d1bc172d69333511582c677c5f6bb2f0f67e62b13c4cd2fc0c6f8b5c71fc0e9b",
  })) {
    assert.equal(
      createHash("sha256")
        .update(fs.readFileSync("reference/" + file + ".html"))
        .digest("hex"),
      expected
    );
  }
});
test("session recovery validates activity, settings and completion", () => {
  assert.deepEqual(
    readDemo("{"),
    readDemo('{"stage":99,"mode":"invalid","completed":"yes"}')
  );
  assert.equal(readDemo('{"stage":2,"completed":true}').stage, 2);
  assert.equal(translator("both")("Hello", "Привет"), "Hello / Привет");
});

test("all learner activities have bilingual practice material and stable source mappings", async () => {
  const { extraWords, weekGrammar, starterRu } = await import(
    "../data/enrichment.ts"
  );
  const { projects, reviewSteps, lessonSteps } = await import(
    "../lib/activities.ts"
  );
  const cues = JSON.parse(fs.readFileSync("data/exercise-ru.v1.json"));
  const mapping = JSON.parse(fs.readFileSync("data/legacy-lessons.v1.json"));
  assert.equal(new Set(lessonSteps).size, 7);
  assert.equal(new Set(reviewSteps).size, 5);
  assert.equal(projects.length, 6);
  for (const l of course.lessons) {
    assert.deepEqual(mapping[l.legacyIndex], {
      id: l.id,
      legacyIndex: l.legacyIndex,
      title: l.title,
    });
    assert.equal(cues[l.id].length, l.exercise.length);
    for (const cue of cues[l.id]) assert.match(cue, /[А-Яа-яЁё]/);
    for (const card of l.cards) assert.match(starterRu[card[2]], /[А-Яа-яЁё]/);
    assert.match(weekGrammar[l.week - 1][1], /[А-Яа-яЁё]/);
    if (l.words.length < 5) {
      const [word, ru, example, translation] = extraWords[l.legacyIndex - 12];
      assert.match(word, /[a-z]/i);
      assert.match(ru, /[А-Яа-яЁё]/);
      assert.match(example, /[a-z]/i);
      assert.match(translation, /[А-Яа-яЁё]/);
      assert.ok(!l.words.some((w) => w[1] === word));
    }
  }
});
