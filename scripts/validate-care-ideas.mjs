// Usage: node scripts/validate-care-ideas.mjs data/care-ideas.v1.json
import { readFileSync } from "node:fs";
const doc = JSON.parse(readFileSync(process.argv[2] || "data/care-ideas.v1.json", "utf8"));
const languages = ["words", "time", "gifts", "service", "touch"];
const efforts = ["quick", "medium", "big"];
const tags = ["quiet", "social", "reliable", "spontaneous", "reassure", "novel", "gentle"];
const cyr = /[А-Яа-яЁё]/, lat = /[A-Za-z]/;
const errors = [];
const ids = new Set();
for (const idea of doc.ideas ?? []) {
  const where = idea.id || "(no id)";
  if (!/^[a-z]{1,8}\d{2}$/.test(idea.id ?? "") || ids.has(idea.id)) errors.push(where + ": id must be unique like words01");
  ids.add(idea.id);
  if (!languages.includes(idea.language)) errors.push(where + ": language");
  if (!efforts.includes(idea.effort)) errors.push(where + ": effort");
  for (const k of ["fit", "avoid"]) {
    if (idea[k] !== undefined && (!Array.isArray(idea[k]) || idea[k].some((x) => !tags.includes(x)))) errors.push(where + ": " + k + " tags");
  }
  if (!lat.test(idea.en ?? "") || !cyr.test(idea.ru ?? "")) errors.push(where + ": en must be English, ru Russian");
  for (const k of ["en", "ru"]) {
    const v = idea[k] ?? "";
    if (v.length < 25 || v.length > 220) errors.push(where + "." + k + ": length " + v.length);
    if (/[—–]/.test(v)) errors.push(where + "." + k + ": no em or en dashes");
  }
}
for (const l of languages) {
  const n = (doc.ideas ?? []).filter((i) => i.language === l).length;
  if (n !== 12) errors.push(l + ": need 12 ideas, found " + n);
  for (const e of efforts) if (!(doc.ideas ?? []).some((i) => i.language === l && i.effort === e)) errors.push(l + ": needs at least one " + e + " idea");
  const p = (doc.phrases ?? []).filter((x) => x.language === l).length;
  if (p !== 6) errors.push(l + ": need 6 phrases, found " + p);
}
for (const p of doc.phrases ?? []) {
  if (!languages.includes(p.language) || !lat.test(p.en ?? "") || !cyr.test(p.ru ?? "")) errors.push("phrase: " + JSON.stringify(p).slice(0, 60));
  if (/[—–]/.test((p.en ?? "") + (p.ru ?? ""))) errors.push("phrase dash: " + p.en);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("OK", doc.ideas.length, "ideas,", doc.phrases.length, "phrases");
