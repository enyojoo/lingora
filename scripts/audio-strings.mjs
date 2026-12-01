// Every string the app can speak, per language, after the same clean-up the browser applies.
// Used by generate-audio.mjs. Pure reads: no network, no cost.
import { readFileSync } from "node:fs";
import { buildRounds } from "../lib/guided.ts";
import { buildRoundsRu, russianLayer } from "../lib/guided-ru.ts";
import { forLearner } from "../lib/ru-forms.ts";
import { speechText } from "../lib/speech.ts";
import { voiceSamples } from "../lib/voices.ts";
import { extraWords, weekGrammar, starterRu } from "../data/enrichment.ts";

const read = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
const raw = read("ru-en.v1.json");
const scenes = read("roleplay.v1.json");
const missions = read("guided-missions.v1.json");

export function collectStrings() {
  const out = { en: new Set(), ru: new Set() };
  const add = (lang, text) => {
    const prepared = speechText(String(text ?? ""));
    if (prepared && prepared.length <= 400) out[lang].add(prepared);
  };
  // The voice-test sentence on the Profile page, so trying a voice plays that voice.
  add("en", voiceSamples.en);
  add("ru", voiceSamples.ru);
  raw.lessons.forEach((l, index) => {
    const extra = extraWords[index - 12];
    const words = extra ? [...l.words, ["", extra[0], extra[1]]] : l.words;
    const phrases = extra ? [...l.phrases, [extra[2], extra[3]]] : l.phrases;
    // Both directions speak both languages (the answer side of a flashcard is spoken too).
    for (const [, en, ru] of words) {
      add("en", en);
      add("ru", ru);
      add("ru", forLearner(ru));
    }
    for (const [en, ru] of phrases) {
      add("en", en);
      add("ru", ru);
      add("ru", forLearner(ru));
    }
    for (const [en, ru] of l.dialog) {
      add("en", en);
      add("ru", ru);
      add("ru", forLearner(ru));
    }
    const mission = missions[l.id];
    add("en", mission.cue[0]);
    add("ru", mission.cue[1]);
    add("ru", forLearner(mission.cue[1]));
    // Round builders cover authored models and listening lines in both courses.
    const unit = {
      kind: "lesson", month: l.month, week: l.week, title: [l.title, l.ru],
      goal: [l.goal, l.goalRu],
      material: { words, phrases, dialog: l.dialog, cards: l.cards.map(([a, b, c]) => [a, b, c + " / " + (starterRu[c] ?? c)]),
        game: l.game, gameRu: l.gameRu, home: l.home, homeRu: l.homeRu },
      grammar: weekGrammar[l.week - 1], scene: scenes[l.id], questions: [], level: "A0",
    };
    const prior = index > 0 ? raw.lessons[index - 1].phrases[0] : null;
    for (const r of buildRounds(l.id, unit, prior)) {
      if (r.audio) add("en", r.audio);
      if (r.model) add("en", r.model[0]);
    }
    const ruId = l.id.replace("ru-en-", "en-ru-");
    if (russianLayer[ruId]) {
      const layer = russianLayer[ruId];
      add("ru", layer.sound.model[0]);
      add("ru", layer.grammar.model[0]);
      for (const r of buildRoundsRu(ruId, {
        words, phrases, dialog: l.dialog, cards: l.cards, scene: scenes[l.id], game: [l.game, l.gameRu],
        mission, starterRu, prior,
      })) {
        if (r.audio) add("ru", r.audio);
        if (r.model) add("ru", r.model[0]);
      }
    }
  });
  return out;
}

export function stats() {
  const s = collectStrings();
  const chars = (set) => [...set].reduce((n, t) => n + t.length, 0);
  return { en: { strings: s.en.size, chars: chars(s.en) }, ru: { strings: s.ru.size, chars: chars(s.ru) } };
}
