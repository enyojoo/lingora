import assert from "node:assert/strict";
import test from "node:test";
import { predictMove, routeFor } from "../lib/guided-optimistic.ts";
import { followingUnit, courseSequence, russianFullSequence } from "../lib/course-sequence.ts";

const r = (stage, key, extra = false) => ({ id: stage + "." + key, stage, task: ["a", "b"], extra });
const rounds = [r("warmup", "recall"), r("warmup", "exchange", true), r("words", "w0"), r("practice", "pattern"), r("reflection", "review")];
const learner = { teacher: false, minutes: 45, resumeStage: null };
const teacher = { teacher: true, minutes: 45, resumeStage: null };
const state = (over = {}) => ({ revision: 3, minutes: 45, round_id: "warmup.recall", results: {}, social: "alone", teacher_leads: false, finished: false, started: true, ...over });

test("the 30 minute route drops the extra rounds", () => {
  assert.deepEqual(routeFor(rounds, 30).map((x) => x.id), ["warmup.recall", "words.w0", "practice.pattern", "reflection.review"]);
  assert.equal(routeFor(rounds, 45).length, 5);
});

test("only the learner can begin, and only when not mid-lesson", () => {
  assert.equal(predictMove(null, rounds, "begin", teacher), null);
  assert.equal(predictMove(state(), rounds, "begin", learner), null);
  const first = predictMove(null, rounds, "begin", { ...learner, minutes: 30 });
  assert.equal(first.started, true);
  assert.equal(first.minutes, 30);
  assert.equal(first.round_id, "warmup.recall");
  assert.equal(first.revision, 1);
  // after a finished lesson, begin starts again with fresh results
  const again = predictMove(state({ finished: true, results: { "warmup.recall": "done" } }), rounds, "begin", learner);
  assert.deepEqual(again.results, {});
  assert.equal(again.finished, false);
});

test("begin resumes at the stage that was reached", () => {
  const resumed = predictMove(null, rounds, "begin", { ...learner, resumeStage: "practice" });
  assert.equal(resumed.round_id, "practice.pattern");
});

test("done and skipped advance the round and record the result", () => {
  const a = predictMove(state(), rounds, "done", learner);
  assert.equal(a.round_id, "warmup.exchange");
  assert.deepEqual(a.results, { "warmup.recall": "done" });
  assert.equal(a.revision, 4);
  const b = predictMove(a, rounds, "skipped", learner);
  assert.equal(b.round_id, "words.w0");
  assert.equal(b.results["warmup.exchange"], "skipped");
});

test("a 30 minute lesson steps over the extra rounds", () => {
  const a = predictMove(state({ minutes: 30 }), rounds, "done", learner);
  assert.equal(a.round_id, "words.w0");
});

test("the learner finishes on the reflection round and the lesson goes back to alone", () => {
  const last = state({ round_id: "reflection.review", social: "joined", teacher_leads: false });
  const end = predictMove(last, rounds, "done", learner);
  assert.equal(end.finished, true);
  assert.equal(end.social, "alone");
  assert.equal(end.teacher_leads, false);
  // the teacher cannot end a lesson, and the learner cannot end it before reflection
  assert.equal(predictMove(state({ round_id: "reflection.review", social: "joined", teacher_leads: true }), rounds, "done", teacher), null);
  assert.equal(predictMove(state({ round_id: "practice.pattern" }), [r("warmup", "recall"), r("practice", "pattern")], "done", learner), null);
});

test("who may move the lesson on", () => {
  // the teacher only when joined and leading
  assert.equal(predictMove(state(), rounds, "done", teacher), null);
  assert.equal(predictMove(state({ social: "joined", teacher_leads: false }), rounds, "done", teacher), null);
  assert.ok(predictMove(state({ social: "joined", teacher_leads: true }), rounds, "done", teacher));
  // the learner not while the teacher leads
  assert.equal(predictMove(state({ social: "joined", teacher_leads: true }), rounds, "done", learner), null);
  // nothing before the lesson starts or after it ends
  assert.equal(predictMove(state({ started: false }), rounds, "done", learner), null);
  assert.equal(predictMove(state({ finished: true }), rounds, "done", learner), null);
});

test("inviting, accepting, handing over and leaving", () => {
  assert.equal(predictMove(state(), rounds, "invite", teacher).social, "offer");
  assert.equal(predictMove(state(), rounds, "invite", learner).social, "invite");
  assert.equal(predictMove(state({ social: "offer" }), rounds, "invite", learner), null);
  assert.equal(predictMove(state({ social: "offer" }), rounds, "accept", learner).social, "joined");
  assert.equal(predictMove(state({ social: "offer" }), rounds, "accept", teacher), null);
  assert.equal(predictMove(state({ social: "invite" }), rounds, "accept", teacher).social, "joined");
  assert.equal(predictMove(state({ social: "joined", teacher_leads: false }), rounds, "handover", learner).teacher_leads, true);
  assert.equal(predictMove(state({ social: "joined" }), rounds, "handover", teacher), null);
  const left = predictMove(state({ social: "joined", teacher_leads: true }), rounds, "leave", learner);
  assert.equal(left.social, "alone");
  assert.equal(left.teacher_leads, false);
});

test("an unknown action is refused", () => {
  assert.equal(predictMove(state(), rounds, "explode", learner), null);
});

test("the next unit follows the lesson's own direction, including the whole Russian course", () => {
  assert.equal(followingUnit("ru-en-012"), "review-01");
  assert.equal(followingUnit("ru-en-013"), "ru-en-014");
  // Russian: every lesson has a successor, reviews included (it used to end at lesson 12)
  assert.equal(followingUnit("en-ru-012"), "review-01");
  assert.equal(followingUnit("en-ru-013"), "en-ru-014");
  assert.equal(followingUnit("en-ru-071"), "en-ru-072");
  assert.equal(followingUnit("en-ru-072"), "review-06");
  assert.equal(russianFullSequence.length, courseSequence.length);
});
