import assert from "node:assert/strict";
import test from "node:test";
import { seeded, buildQuestion, duelDeck, duelQuestion, usableWords, questionUniverse, shuffleWith } from "../lib/word-game.ts";

const words = [
  ["", "Hello", "Привет"], ["", "Goodbye", "До свидания"], ["", "Thank you", "Спасибо"], ["", "Please", "Пожалуйста"],
  ["", "Yes", "Да"], ["", "No", "Нет"], ["", "Water", "Вода"], ["", "Bread", "Хлеб"], ["", "", "empty"],
];
const pool = [["", "Milk", "Молоко"], ["", "Hello", "Привет"], ["", "Tea", "Чай"]];

test("a seed always gives the same sequence, and different seeds differ", () => {
  const a = seeded("abc"), b = seeded("abc"), c = seeded("abd");
  const xs = Array.from({ length: 5 }, a), ys = Array.from({ length: 5 }, b), zs = Array.from({ length: 5 }, c);
  assert.deepEqual(xs, ys);
  assert.notDeepEqual(xs, zs);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});

test("seeded shuffles repeat exactly", () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(shuffleWith(items, seeded("s")), shuffleWith(items, seeded("s")));
  assert.deepEqual([...shuffleWith(items, seeded("s"))].sort(), items);
});

test("every game builds a valid question: the answer is among the options and wrong answers are distinct", () => {
  const usable = usableWords(words);
  assert.equal(usable.length, 8);
  const universe = questionUniverse(usable, pool);
  for (const game of ["dash", "find", "listen"]) {
    for (let k = 0; k < usable.length; k++) {
      const q = buildQuestion(game, usable[k], universe, "en", seeded(game + k));
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4);
      assert.ok(q.answer >= 0 && q.answer < 4);
      const right = game === "dash" ? usable[k][2] : usable[k][1];
      assert.equal(q.options[q.answer], right);
      assert.equal(q.term, usable[k][1]);
      assert.equal(q.reveal, usable[k][1] + " · " + usable[k][2]);
    }
  }
  // the pool never repeats a lesson word as a wrong answer
  assert.equal(universe.filter((w) => w[1] === "Hello").length, 1);
});

test("two phones build exactly the same question from the same seed and position", () => {
  const usable = usableWords(words);
  const deck = duelDeck(usable.length, seeded("room-1"));
  assert.equal(deck.length, 8);
  assert.equal(new Set(deck).size, 8);
  for (const game of ["dash", "find", "listen"])
    for (let position = 0; position < deck.length; position++) {
      const phoneA = duelQuestion(game, usable, pool, "en", "room-1", deck, position);
      const phoneB = duelQuestion(game, usable, pool, "en", "room-1", deck, position);
      assert.deepEqual(phoneA, phoneB);
    }
  // a different room gets different option orders at least somewhere
  const other = deck.map((_, p) => duelQuestion("dash", usable, pool, "en", "room-2", deck, p).options.join("|"));
  const same = deck.map((_, p) => duelQuestion("dash", usable, pool, "en", "room-1", deck, p).options.join("|"));
  assert.notDeepEqual(other, same);
  assert.equal(duelQuestion("dash", usable, pool, "en", "room-1", deck, 99), null);
});

test("a round is at most ten questions", () => {
  assert.equal(duelDeck(40, seeded("x")).length, 10);
  assert.equal(duelDeck(3, seeded("x")).length, 3);
});
