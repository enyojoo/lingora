import assert from "node:assert/strict";
import test from "node:test";
import { parseDuelRow, revealOutcome, isNewer } from "../lib/duel-state.ts";

const base = { id: "d1", lesson: "ru-en-001", game: "dash", seed: "abc", words: [3, 1, 4], host: "u1", position: 0, total: 3, phase: "answering", revision: 1, streak: 0, best: 0, bothRight: 0, mine: null, partnerLocked: false, answer: null, theirs: null };

test("the database row is read defensively", () => {
  assert.equal(parseDuelRow(null), null);
  assert.equal(parseDuelRow({}), null);
  assert.equal(parseDuelRow({ ...base, game: "chess" }), null);
  assert.equal(parseDuelRow({ ...base, phase: "paused" }), null);
  assert.equal(parseDuelRow({ ...base, words: [1] }), null);
  const row = parseDuelRow({ ...base, mine: 2, theirs: 9, answer: "x", streak: 3.7, words: [3, "x", 1, 4] });
  assert.equal(row.mine, 2);
  assert.equal(row.theirs, null, "a choice outside 0-3 is ignored");
  assert.equal(row.answer, null);
  assert.equal(row.streak, 3);
  assert.deepEqual(row.words, [3, 1, 4]);
});

test("how a round went", () => {
  assert.equal(revealOutcome({ answer: null, mine: 1, theirs: 1 }), "none");
  assert.equal(revealOutcome({ answer: 2, mine: 2, theirs: 2 }), "both");
  assert.equal(revealOutcome({ answer: 2, mine: 2, theirs: 0 }), "me");
  assert.equal(revealOutcome({ answer: 2, mine: 1, theirs: 2 }), "them");
  assert.equal(revealOutcome({ answer: 2, mine: 1, theirs: 3 }), "none");
});

test("a poll never takes the screen backwards", () => {
  const on = (over) => ({ ...base, target: "en", question: null, reveal: null, ...over });
  assert.equal(isNewer(null, on({})), true);
  assert.equal(isNewer(on({ revision: 3 }), on({ revision: 2 })), false);
  assert.equal(isNewer(on({ revision: 2 }), on({ revision: 3 })), true);
  // same step: my own tap is already shown, an older poll that does not know it must not erase it
  assert.equal(isNewer(on({ mine: 1 }), on({ mine: null })), false);
  assert.equal(isNewer(on({ mine: null }), on({ mine: 1 })), true);
  assert.equal(isNewer(on({}), on({ partnerLocked: true })), true);
  assert.equal(isNewer(on({ partnerLocked: true }), on({ partnerLocked: false })), false);
  assert.equal(isNewer(on({ id: "a" }), on({ id: "b" })), true);
});
