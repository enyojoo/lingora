import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildRoundsRu, russianLayer, russianUnitIds } from "../lib/guided-ru.ts";
import { forLearner } from "../lib/ru-forms.ts";
import { translit } from "../lib/translit.ts";
import { extraWords, starterRu } from "../data/enrichment.ts";

const raw = JSON.parse(readFileSync("data/ru-en.v1.json", "utf8"));
const scenes = JSON.parse(readFileSync("data/roleplay.v1.json", "utf8"));
const missions = JSON.parse(readFileSync("data/guided-missions.v1.json", "utf8"));
const cyr = /[А-Яа-яЁё]/;
const stages = ["warmup", "words", "listening", "practice", "dialogue", "conversation", "reflection"];

function rounds(id) {
  const src = id.replace("en-ru-", "ru-en-");
  const i = raw.lessons.findIndex((l) => l.id === src);
  const l = raw.lessons[i];
  const extra = extraWords[i - 12];
  return buildRoundsRu(id, {
    words: extra ? [...l.words, ["", extra[0], extra[1]]] : l.words,
    phrases: extra ? [...l.phrases, [extra[2], extra[3]]] : l.phrases, dialog: l.dialog, cards: l.cards,
    scene: scenes[src], game: [l.game, l.gameRu], mission: missions[src], starterRu,
    prior: i > 0 ? raw.lessons[i - 1].phrases[0] : null,
  });
}

test("Russian course covers all 72 lessons mirroring the source order", () => {
  assert.equal(russianUnitIds.length, 72);
  russianUnitIds.forEach((id, i) => {
    assert.equal(id, "en-ru-" + String(i + 1).padStart(3, "0"));
    const layer = russianLayer[id];
    assert.ok(layer.sound.tr && cyr.test(layer.sound.model[0]), id + " sound");
    assert.ok(/[A-Za-z]/.test(layer.grammar.task[0]) && cyr.test(layer.grammar.task[1]), id + " grammar pair");
    assert.ok(cyr.test(layer.title[1]) && /[A-Za-z]/.test(layer.title[0]), id + " title");
  });
});

test("Russian rounds: Cyrillic targets, English glosses, stage coverage, safe ids", () => {
  for (const id of russianUnitIds) {
    const rs = rounds(id);
    assert.equal(new Set(rs.map((r) => r.id)).size, rs.length, id + " unique round ids");
    for (const r of rs) {
      assert.match(r.id, /^(warmup|words|listening|practice|dialogue|conversation|reflection)\.[a-zA-Z0-9]{1,32}$/);
      assert.equal(r.lang, "ru");
      if (!["words.sound", "practice.pattern"].includes(r.id)) // authored notes may compare with English
        assert.ok(!/English/.test(r.task[0]) && !/по-английски|на английском/.test(r.task[1]), id + " " + r.id + " mentions English");
      if (r.model) {
        assert.ok(cyr.test(r.model[0]), id + " " + r.id + " target must be Russian");
        assert.ok(/[A-Za-z]/.test(r.model[1]), id + " " + r.id + " gloss must be English");
        assert.ok(r.translit, id + " " + r.id + " reading aid");
      }
      if (r.audio) assert.ok(cyr.test(r.audio), id + " audio is Russian");
      if (r.choices) {
        assert.ok(r.choices.length >= 2 && r.correct >= 0 && r.correct < r.choices.length);
        assert.ok(r.choices.every((c) => /[A-Za-z]/.test(c)), "choices are English meanings");
      }
      if (r.order) assert.ok(r.order.length >= 3 && r.order.every((w) => cyr.test(w)));
    }
    for (const s of stages) assert.ok(rs.some((r) => r.stage === s), id + " has " + s);
    assert.ok(rs.filter((r) => !r.extra).length >= 15, id + " core route");
    assert.ok(rs.some((r) => r.id === "words.sound") && rs.some((r) => r.id === "practice.pattern"));
  }
});

test("self-referential gender forms show both and never only the feminine", () => {
  assert.equal(forLearner("Я счастлива."), "Я счастлив / счастлива.");
  assert.equal(forLearner("Привет"), "Привет");
  for (const id of russianUnitIds)
    for (const r of rounds(id))
      for (const text of [r.model?.[0], r.audio])
        assert.ok(!["Я счастлива.", "Я устала. А ты?", "Я сегодня устала.", "Студентка"].includes(text ?? ""), id + " " + r.id);
});

test("transliteration is a readable letter-by-letter aid", () => {
  assert.equal(translit("Привет"), "Preevyet");
  assert.equal(translit("Что это?"), "Chto eto?");
});
