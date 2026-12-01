import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Only the fixed, version-controlled references are inputs to this offline importer.
function readSource(name) {
  const html = readFileSync(
    new URL("../reference/" + name, import.meta.url),
    "utf8"
  );
  const script = html.split("<script>")[1].split("</script>")[0];
  const read = (expression) =>
    JSON.parse(
      JSON.stringify(runInNewContext(expression, {}, { timeout: 500 }))
    );
  return {
    script,
    lessons: read(script.split("const $=")[0] + "\nL"),
    literal: (name) =>
      read(script.match(new RegExp("const " + name + "=(\\[.*?\\]);"))[1]),
  };
}
const complete = readSource("english-together-complete.html");
const original = readSource("english-together.html");
assert.equal(original.lessons.length, 12);
assert.equal(complete.lessons.length, 72);
assert.deepEqual(complete.lessons.slice(0, 12), original.lessons);
const identities = JSON.parse(
  readFileSync(
    new URL("../data/legacy-lessons.v1.json", import.meta.url),
    "utf8"
  )
);
assert.deepEqual(
  complete.lessons.map((l) => l.title),
  identities.map((l) => l.title)
);
const lessons = [...original.lessons, ...complete.lessons.slice(12)].map(
  (lesson, index) => ({
    id: identities[index].id,
    legacyIndex: index,
    month: Math.floor(index / 12) + 1,
    week: Math.floor(index / 3) + 1,
    ...lesson,
    cards: lesson.cards.map(([prompt, ru, example]) => [
      index === 1 ? prompt + " Guess the feeling." : prompt,
      ru,
      example,
    ]),
  })
);
const output = {
  version: 1,
  months: complete.literal("months"),
  weeks: complete.literal("weeks").map((week) => week.split(" · ")),
  milestones: complete.literal("milestones"),
  traditions: [
    ...original.script.matchAll(
      /table\((\[\['Good morning, my love\.'.*?\]\]|\[\['What are you doing\?'.*?\]\]|\[\['How was your day\?'.*?\]\])\)/g
    ),
  ].flatMap((match) => runInNewContext(match[1])),
  monthOneReflection: quotedPairs(
    original.script,
    "What was your favorite lesson?",
    "|"
  ),
  reflection: quotedPairs(complete.script, "What was fun?", "~"),
  skills: quotedPairs(
    complete.script,
    "I can understand familiar phrases.",
    "|"
  ),
  colors: runInNewContext(
    complete.script.match(/(\[\['Red','Красный'.*?\]\])\.map/)[1]
  ),
  numbers: [...Array(21).keys(), 21, 25, 29, 30, 40, 50, 60, 70, 80, 90].map(
    (number) => [
      number,
      "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
        " "
      )[number] ??
        {
          21: "twenty-one",
          25: "twenty-five",
          29: "twenty-nine",
          30: "thirty",
          40: "forty",
          50: "fifty",
          60: "sixty",
          70: "seventy",
          80: "eighty",
          90: "ninety",
        }[number],
    ]
  ),
  lessons,
};
function quotedPairs(script, start, separator) {
  const list =
    script.slice(script.indexOf("['" + start)).split("].map")[0] + "]";
  return runInNewContext(list).map((item) => item.split(separator));
}
writeFileSync(
  new URL("../data/ru-en.v1.json", import.meta.url),
  // House style: no em or en dashes in learner-facing text.
  JSON.stringify(output, null, 2)
    .replaceAll("\u2014", "-")
    .replaceAll("\u2013", "-") + "\n"
);
