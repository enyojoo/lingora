// Usage: node scripts/validate-ru-layer.mjs data/en-ru.part-2.json [first last]
import { readFileSync } from "node:fs";
const [file, first = "13", last = "72"] = process.argv.slice(2);
const doc = JSON.parse(readFileSync(file, "utf8"));
const cyr = /[А-Яа-яЁё]/, lat = /[A-Za-z]/;
const errors = [];
const pair = (v, where) => {
  if (!Array.isArray(v) || v.length !== 2 || typeof v[0] !== "string" || typeof v[1] !== "string")
    return errors.push(where + ": must be [english, russian]");
  if (!lat.test(v[0]) || !cyr.test(v[1])) errors.push(where + ": first must be English, second Russian");
};
const target = (v, where) => {
  if (!Array.isArray(v) || v.length !== 2) return errors.push(where + ": must be [russian, english]");
  if (!cyr.test(v[0]) || !lat.test(v[1])) errors.push(where + ": first must be Russian target, second English gloss");
};
const lessons = doc.lessons ?? {};
for (let n = Number(first); n <= Number(last); n++) {
  const id = "en-ru-" + String(n).padStart(3, "0"), L = lessons[id];
  if (!L) { errors.push(id + ": missing"); continue; }
  const extra = Object.keys(L).filter((k) => !["title", "goal", "game", "home", "scene", "sound", "grammar"].includes(k));
  if (extra.length) errors.push(id + ": unknown keys " + extra);
  pair(L.title, id + ".title"); pair(L.goal, id + ".goal");
  if (L.game) pair(L.game, id + ".game");
  if (L.home) pair(L.home, id + ".home");
  if (L.scene) pair(L.scene, id + ".scene");
  pair(L.sound?.task, id + ".sound.task"); target(L.sound?.model, id + ".sound.model");
  if (!L.sound?.tr || !lat.test(L.sound.tr) || cyr.test(L.sound.tr)) errors.push(id + ".sound.tr: Latin reading aid required");
  pair(L.grammar?.task, id + ".grammar.task"); target(L.grammar?.model, id + ".grammar.model");
  for (const [k, v] of [["title", L.title], ["goal", L.goal], ["game", L.game], ["home", L.home], ["scene", L.scene]])
    if (v && (/English/.test(v[0]) || /англи[йс]/i.test(v[1]))) errors.push(id + "." + k + ": must not mention English");
  for (const [k, v] of [["sound.task", L.sound?.task], ["grammar.task", L.grammar?.task]])
    if (v && (v[0].length < 50 || v[0].length > 480)) errors.push(id + "." + k + ": English text length " + v[0].length);
}
const unknown = Object.keys(lessons).filter((k) => { const n = Number(k.slice(-3)); return n < Number(first) || n > Number(last); });
if (unknown.length) errors.push("lessons outside range: " + unknown);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("OK", Object.keys(lessons).length, "lessons");
