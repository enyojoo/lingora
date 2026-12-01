import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { discover, buildDeck, dailyCard, imageFormat, imageLimit } from "../lib/discover.ts";
import {
  liftCover,
  lockLocal,
  nextLocal,
  presentation,
  skipLocal,
  startRound,
} from "../lib/pass-play.ts";
import { visibleSession } from "../lib/session-view.ts";

test("launch deck has 120 distinct bilingual cards in 10 categories", () => {
  assert.equal(discover.cards.length, 120);
  assert.equal(new Set(discover.cards.map((card) => card.en)).size, 120);
  assert.equal(new Set(discover.cards.map((card) => card.ru)).size, 120);
  for (const category of [
    "introductions",
    "affection",
    "childhood",
    "culture",
    "dreams",
    "trust",
    "humor",
    "future",
    "gratitude",
    "values",
  ])
    assert.equal(
      discover.cards.filter((card) => card.category === category).length,
      12
    );
  for (const [kind, count] of [
    ["choice", 10],
    ["rather", 8],
    ["prediction", 8],
    ["likely", 8],
    ["compliment", 12],
  ])
    assert.equal(
      discover.cards.filter((card) => card.kind === kind).length,
      count
    );
  assert.ok(discover.cards.some((card) => card.sensitivity === "optional"));
  assert.ok(
    discover.cards.filter((card) => card.sensitivity === "everyday").length >
      100
  );
  for (const card of discover.cards) {
    assert.match(card.en, /[A-Za-z]/);
    assert.match(card.ru, /[А-Яа-яЁё]/);
    assert.match(card.starterEn, /[A-Za-z]/);
    assert.match(card.starterRu, /[А-Яа-яЁё]/);
    assert.equal(/compatib|совместим/i.test(card.en + card.ru), false);
    if (card.kind === "likely") assert.equal(card.choices.length, 2);
  }
  assert.equal(discover.dates.length, 12);
  assert.equal(discover.dates.filter((item) => item.guess).length, 2);
  assert.deepEqual(
    discover.projects.map((item) => item.month),
    [1, 2, 3, 4, 5, 6]
  );
  assert.equal(discover.stories.length, 6);
  assert.equal(discover.truths.length, 8);
  assert.equal(buildDeck("choice", { limit: 4, random: () => 0 }).length, 4);
  assert.notEqual(
    buildDeck("discover", { random: () => 0.99, previous: discover.cards.find((c) => c.kind === "open").id })[0],
    discover.cards.find((c) => c.kind === "open").id
  );
  const day = dailyCard(new Date("2026-06-15T23:30:00Z"));
  assert.equal(day.sensitivity, "everyday");
  assert.equal(dailyCard(new Date("2026-06-15T01:00:00Z")).id, day.id);
});

test("same-device answers stay out of the screen model until both are locked", () => {
  let round = startRound(["disc-001", "disc-002"]);
  round = lockLocal(round, "a", "Lanternfish");
  assert.equal(presentation(round).phase, "cover");
  assert.equal(JSON.stringify(presentation(round)).includes("Lanternfish"), false);
  round = liftCover(round);
  assert.equal(JSON.stringify(presentation(round)).includes("Lanternfish"), false);
  round = skipLocal(round);
  assert.equal(JSON.stringify(round).includes("Lanternfish"), false);
  assert.equal(presentation(round).cardId, "disc-002");
  round = lockLocal(round, "a", "First", "guess one");
  round = liftCover(round);
  round = lockLocal(round, "b", "Second", "guess two");
  const open = presentation(round);
  assert.equal(open.phase, "reveal");
  assert.equal(open.answers.a, "First");
  assert.equal(open.answers.b, "Second");
  round = nextLocal(round);
  assert.equal(round.phase, "done");
  assert.equal(JSON.stringify(presentation(round)).includes("First"), false);
});

test("a two-device view drops partner answers before reveal", () => {
  const base = {
    id: "session",
    activity: "discover",
    cardIds: ["disc-001"],
    position: 0,
    revision: 1,
    mine: { answer: "mine", guess: "" },
    partnerLocked: true,
  };
  const hidden = visibleSession({
    ...base,
    phase: "answering",
    entries: [{ userId: "partner", answer: "secret partner", guess: "" }],
  });
  assert.equal(hidden.entries, null);
  assert.equal(JSON.stringify(hidden).includes("secret partner"), false);
  const shown = visibleSession({
    ...base,
    phase: "revealed",
    entries: [{ userId: "partner", answer: "secret partner", guess: "" }],
  });
  assert.equal(shown.entries[0].answer, "secret partner");
});

test("memory images accept jpeg, png and webp signatures only", () => {
  const png = new Uint8Array(12);
  png.set([137, 80, 78, 71]);
  assert.equal(imageFormat(png, "image/png"), "image/png");
  assert.equal(imageFormat(png, "image/svg+xml"), null);
  const jpeg = new Uint8Array(12);
  jpeg.set([255, 216, 255]);
  assert.equal(imageFormat(jpeg, "image/jpeg"), "image/jpeg");
  const webp = new Uint8Array(12);
  webp.set([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]);
  assert.equal(imageFormat(webp, "image/webp"), "image/webp");
  assert.equal(imageFormat(new Uint8Array(imageLimit + 1), "image/png"), null);
});

test("together tables enable row-level security and hide locks from direct reads", () => {
  const sql = readFileSync(
    "supabase/migrations/202612010006_together.sql",
    "utf8"
  );
  for (const table of [
    "together_sessions",
    "together_locks",
    "saved_prompts",
    "memories",
  ])
    assert.ok(sql.includes("alter table public." + table + " enable row level security;"));
  assert.equal(sql.includes("grant select on public.together_locks"), false);
  assert.match(sql, /phase = 'revealed'/);
});
