import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildRounds, routeLength } from "../lib/guided.ts";
import { extraWords, weekGrammar, starterRu } from "../data/enrichment.ts";

const raw = JSON.parse(readFileSync("data/ru-en.v1.json", "utf8"));
const scenes = JSON.parse(readFileSync("data/roleplay.v1.json", "utf8"));
const translations = JSON.parse(readFileSync("data/exercise-ru.v1.json", "utf8"));
const missions = JSON.parse(
  readFileSync("data/guided-missions.v1.json", "utf8")
);

function unitLesson(id) {
  const l = raw.lessons.find((x) => x.id === id);
  const extra = extraWords[l.legacyIndex - 12];
  const words = [...l.words];
  if (extra) words.push(["", extra[0], extra[1]]);
  const phrases = [...l.phrases];
  if (extra) phrases.push([extra[2], extra[3]]);
  return {
    kind: "lesson",
    month: l.month,
    week: l.week,
    title: [l.title, l.ru],
    goal: l.legacyIndex >= 12 ? [l.game, l.gameRu] : [l.goal, l.goalRu],
    material: {
      words,
      phrases,
      dialog: l.dialog,
      cards: l.cards.map(([a, b, c]) => [a, b, c + " / " + starterRu[c]]),
      game: l.game,
      gameRu: l.gameRu,
      home: l.home,
      homeRu: l.homeRu,
    },
    grammar: weekGrammar[l.week - 1],
    scene: scenes[l.id],
    questions: l.exercise.map(
      ([q], i) => [q.replace(/ \([^)]*\)$/, ""), translations[l.id][i]]
    ),
    level: raw.months[l.month - 1][2],
  };
}

test("guided rounds for all lessons and week-one authoring", () => {
  for (const l of raw.lessons) {
    assert.ok(missions[l.id], "mission for " + l.id);
    const unit = unitLesson(l.id);
    const index = raw.lessons.findIndex((x) => x.id === l.id);
    const prior = index > 0 ? raw.lessons[index - 1].phrases[0] : null;
    const rounds = buildRounds(l.id, unit, prior);
    assert.ok(rounds.length >= 12, l.id + " round count");
    assert.ok(
      routeLength(rounds, 30) < routeLength(rounds, 45),
      l.id + " 45 route longer"
    );
    assert.ok(rounds.some((r) => r.id === "reflection.transfer"));
    if (l.month >= 2) {
      assert.ok(rounds.find((r) => r.id === "listening.listen1"), l.id);
    }
  }

  const one = buildRounds("ru-en-001", unitLesson("ru-en-001"), null);
  assert.ok(one.find((r) => r.id === "warmup.recall")?.task[0].includes("invented"));
  assert.ok(one.find((r) => r.id === "conversation.intro"));
  for (const l of raw.lessons) {
    const unit = unitLesson(l.id);
    const index = raw.lessons.findIndex((x) => x.id === l.id);
    const prior = index > 0 ? raw.lessons[index - 1].phrases[0] : null;
    const rounds = buildRounds(l.id, unit, prior);
    const recall = rounds.find((r) => r.id === "warmup.recall");
    assert.ok(recall && !recall.task[0].startsWith("Greet someone at the door"), l.id);
    assert.ok(
      rounds.some((r) => r.stage === "conversation" && r.id !== "conversation.mission"),
      l.id + " authored conversation"
    );
  }

  const three = buildRounds("ru-en-003", unitLesson("ru-en-003"), ["Hi", "Привет"], {
    favouriteFood: "pasta",
  });
  assert.ok(three.find((r) => r.id === "conversation.cafedate"));
  assert.ok(three.find((r) => r.id === "conversation.help"));

  const withFood = buildRounds("ru-en-017", unitLesson("ru-en-017"), null, {
    favouriteFood: "pasta",
  });
  assert.ok(
    withFood
      .find((r) => r.id === "conversation.takeorder")
      .choices.some((c) => c.includes("pasta"))
  );
});