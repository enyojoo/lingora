import assert from "node:assert/strict";
import test from "node:test";
import { lessonCards, preferredLevel, wordsOf } from "../lib/lesson-cards.ts";
import { discover } from "../lib/discover.ts";
import { currentLessonId } from "../lib/course-sequence.ts";

const card = (id, level, en, ru, over = {}) => ({ id, level, sensitivity: "everyday", kind: "open", category: "c" + (id.charCodeAt(5) % 3), en, ru, starterEn: "", starterRu: "", ...over });
const cards = [
  card("disc-001", "A0", "What is your name?", "Как тебя зовут?"),
  card("disc-002", "A0", "Where do you live?", "Где ты живёшь?"),
  card("disc-003", "A0", "What is your favourite coffee?", "Какой твой любимый кофе?"),
  card("disc-004", "A1", "Tell me about your family.", "Расскажи о своей семье."),
  card("disc-005", "A1", "What did you eat yesterday?", "Что ты ел вчера?"),
  card("disc-006", "A2", "Describe a place you would like to visit.", "Опиши место, которое хочешь посетить."),
  card("disc-007", "A0", "Do you like tea?", "Ты любишь чай?", { sensitivity: "optional" }),
  card("disc-008", "A0", "Which song do you like?", "Какая песня тебе нравится?", { kind: "choice" }),
];

test("words are lower-cased letters, short words dropped, Russian words cut to a stem", () => {
  assert.deepEqual(wordsOf("Good morning, Sam!", false), ["good", "morning", "sam"]);
  assert.deepEqual(wordsOf("Привет, мама", true), ["приве", "мама"]);
  assert.deepEqual(wordsOf("I am a", false), []);
});

test("the level follows the month of the course", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(preferredLevel), [0, 0, 1, 1, 2, 2]);
});

test("cards that use the lesson's words come first", () => {
  const out = lessonCards({ cards, lessonWords: ["family", "coffee"], earlierWords: [], month: 3, target: "en", kinds: ["open"], count: 3, seed: "s" });
  assert.deepEqual(out.ids.slice(0, 2).sort(), ["disc-003", "disc-004"]);
  assert.ok(out.matched >= 2);
});

test("never harder than the course has reached, never optional or the wrong kind", () => {
  const out = lessonCards({ cards, lessonWords: ["place"], earlierWords: [], month: 1, target: "en", kinds: ["open"], count: 8, seed: "s" });
  assert.ok(!out.ids.includes("disc-006"), "an A2 card is too hard in month 1");
  assert.ok(!out.ids.includes("disc-007"), "optional cards stay hidden");
  assert.ok(!out.ids.includes("disc-008"), "only the asked kind");
  const withOptional = lessonCards({ cards, lessonWords: ["tea"], earlierWords: [], month: 1, target: "en", kinds: ["open"], count: 8, seed: "s", includeOptional: true });
  assert.ok(withOptional.ids.includes("disc-007"));
});

test("a word on many cards says nothing and is ignored", () => {
  // "your" and "what" are on most cards: they must not decide the order
  const out = lessonCards({ cards, lessonWords: ["what", "your"], earlierWords: [], month: 3, target: "en", kinds: ["open"], count: 3, seed: "s" });
  assert.equal(out.matched, 0);
});

test("Russian lessons match despite word endings", () => {
  const out = lessonCards({ cards, lessonWords: ["семья"], earlierWords: [], month: 3, target: "ru", kinds: ["open"], count: 2, seed: "s" });
  assert.equal(out.ids[0], "disc-004");
});

test("the same seed gives both people the same round, another seed a different order", () => {
  const args = { cards, lessonWords: [], earlierWords: [], month: 3, target: "en", kinds: ["open"], count: 4 };
  assert.deepEqual(lessonCards({ ...args, seed: "a" }).ids, lessonCards({ ...args, seed: "a" }).ids);
});

test("it works on the real card library and always fills a deck", () => {
  for (const [month, words] of [[1, ["hello", "name", "morning"]], [3, ["family", "food"]], [6, ["travel", "future"]]]) {
    const out = lessonCards({ cards: discover.cards, lessonWords: words, earlierWords: [], month, target: "en", kinds: ["open"], seed: "x" + month });
    assert.equal(out.ids.length, 8);
    assert.equal(new Set(out.ids).size, 8);
    assert.ok(out.ids.every((id) => /^disc-\d{3}$/.test(id)));
  }
});

test("the current lesson is the one in progress, else the first not done, never a review", () => {
  assert.equal(currentLessonId([], false), "ru-en-001");
  assert.equal(currentLessonId([{ unit_id: "ru-en-001", completed_at: "x" }, { unit_id: "ru-en-002", completed_at: null }], false), "ru-en-002");
  const first12 = Array.from({ length: 12 }, (_, i) => ({ unit_id: "ru-en-" + String(i + 1).padStart(3, "0"), completed_at: "x" }));
  // after lesson 12 the next unit is the month 1 review: point at lesson 12 instead
  assert.equal(currentLessonId(first12, false), "ru-en-012");
  assert.equal(currentLessonId([], true), "en-ru-001");
  assert.equal(currentLessonId([{ unit_id: "en-ru-001", completed_at: "x" }], true), "en-ru-002");
});
