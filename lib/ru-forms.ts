/**
 * The English-to-Russian course is written for a man learning from a woman, so words and phrases
 * where the speaker's own gender shows are given in both forms. Exact-match table, Month 1.
 */
import extra from "../data/en-ru-forms.v1.json" with { type: "json" };
const builtin: Record<string, string> = {
  "Счастливая": "Счастливый / счастливая",
  "Грустная": "Грустный / грустная",
  "Уставшая": "Уставший / уставшая",
  "Голодная": "Голодный / голодная",
  "Обеспокоенная": "Обеспокоенный / обеспокоенная",
  "Я счастлива.": "Я счастлив / счастлива.",
  "Я сегодня устала.": "Я сегодня устал / устала.",
  "Я устала. А ты?": "Я устал / устала. А ты?",
  "Я счастлива. А ты?": "Я счастлив / счастлива. А ты?",
  "Студентка": "Студент / студентка",
  "Я студентка. / Я работаю.": "Я студент / студентка. / Я работаю.",
};
const forms: Record<string, string> = { ...builtin, ...((extra as { forms?: Record<string, string> }).forms ?? {}) };
export function forLearner(ru: string) {
  return forms[ru] ?? ru;
}

const swaps: [RegExp, string][] = [
  [/по-английски/g, "по-русски"],
  [/английск(ий|ого|ому|им|ом|ую|ой|ие|их|ими)/g, (m: string) => "русск" + m.slice(8)] as unknown as [RegExp, string],
];
/** Instruction text borrowed from the English course: point it at Russian instead of English. */
export function retarget(pair: readonly [string, string]): [string, string] {
  let ru = pair[1];
  for (const [re, to] of swaps) ru = ru.replace(re, to as string);
  ru = ru.replace(/Английск/g, "Русск");
  return [pair[0].replace(/\ban English\b/gi, "a Russian").replace(/\bEnglish\b/g, "Russian"), ru];
}
