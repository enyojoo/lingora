import "server-only";
import scenes from "../data/roleplay.v1.json";
import reviewsRaw from "../data/en-ru-reviews.v1.json";
import { extraWords, starterRu } from "../data/enrichment";
import { course } from "./course-data";
import { russianLayer } from "./guided-ru";
import { forLearner, retarget } from "./ru-forms";

type Pair = [string, string];
type Triple = [string, string, string];
type ReviewsFile = {
  shared: { skills: Pair[]; reflection: Pair[]; monthOneReflection: Pair[] };
  months: Record<string, { milestone: Pair; project: Pair; selfCheck: Pair[] }>;
};
const reviews = reviewsRaw as unknown as ReviewsFile;

const ruNumbers = [
  "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять",
  "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать", "шестнадцать",
  "семнадцать", "восемнадцать", "девятнадцать", "двадцать", "двадцать один", "двадцать два",
  "двадцать три", "двадцать четыре", "двадцать пять", "двадцать шесть", "двадцать семь",
  "двадцать восемь", "двадцать девять", "тридцать", "тридцать один",
];

const strip = (w: string) => w.replace(/[.,!?…;:«»"()---]/g, "");
/** Practice cloze items generated from the phrases: [shown, English meaning] plus the hidden answer. */
export function russianBlanks(id: string) {
  const l = course.lessons.find((x) => x.id === id.replace("en-ru-", "ru-en-"));
  if (!l) return { questions: [] as Pair[], answers: [] as string[] };
  const questions: Pair[] = [];
  const answers: string[] = [];
  for (const [en, ruRaw] of l.phrases) {
    const ru = forLearner(ruRaw);
    if (/[…/]/.test(ru)) continue;
    const tokens = ru.split(/\s+/);
    if (tokens.length < 2) continue;
    let best = -1,
      len = 0;
    tokens.forEach((tk, i) => {
      const w = strip(tk);
      if (w.length >= 3 && w.length >= len) {
        best = i;
        len = w.length;
      }
    });
    if (best < 0) continue;
    const word = strip(tokens[best]);
    questions.push([tokens.map((tk, i) => (i === best ? tk.replace(word, "___") : tk)).join(" "), en]);
    answers.push(word);
    if (questions.length === 6) break;
  }
  return { questions, answers };
}
export const normaliseRu = (v: string) =>
  strip(v.trim().toLowerCase()).replace(/ё/g, "е");

export function russianLessonUnit(id: string) {
  const layer = russianLayer[id];
  const index = course.lessons.findIndex((l) => l.id === id.replace("en-ru-", "ru-en-"));
  if (!layer || index < 0) return null;
  const l = course.lessons[index];
  const extra = extraWords[index - 12];
  const words: Triple[] = l.words.map(([icon, en, ru]) => [icon, forLearner(ru), en]);
  if (extra) words.push(["", forLearner(extra[1]), extra[0]]);
  const phrases: Pair[] = l.phrases.map(([en, ru]) => [forLearner(ru), en]);
  if (extra) phrases.push([forLearner(extra[3]), extra[2]]);
  const dialog: Pair[] = l.dialog.map(([en, ru]) => {
    const prefix = /^[AB]:\s*/.exec(en)?.[0] ?? "";
    return [prefix + forLearner(ru), en.replace(/^[AB]:\s*/, "")];
  });
  const cards: Triple[] = l.cards.map(([enRaw, ruRaw, starter]) => {
    const [en, ru] = retarget([enRaw, ruRaw]);
    return [
    ru,
    en,
    (starterRu as Record<string, string>)[starter]
      ? forLearner((starterRu as Record<string, string>)[starter]) + " / " + starter
      : starter,
  ] as Triple;
  });
  const scene = layer.scene ?? retarget(scenes[l.id as keyof typeof scenes] as Pair);
  const home = layer.home ?? retarget([l.home, l.homeRu]);
  const game = layer.game ?? retarget([l.game, l.gameRu]);
  return {
    kind: "lesson" as const,
    target: "ru" as const,
    month: l.month,
    title: layer.title,
    goal: layer.goal,
    material: { words, phrases, dialog, cards, game: game[0], gameRu: game[1], home: home[0], homeRu: home[1] },
    supplement:
      l.id === "ru-en-004"
        ? course.numbers.map(([n]) => [ruNumbers[n - 1] ?? String(n), String(n)])
        : l.id === "ru-en-010"
          ? course.colors.map(([en, ru]) => [ru, en])
          : l.id === "ru-en-012"
            ? course.traditions.map(([en, ru]) => [ru, en])
            : [],
    grammar: layer.grammar.task,
    scene,
    questions: russianBlanks(id).questions,
    level: course.months[l.month - 1][2],
  };
}

export function russianReviewUnit(i: number) {
  const month = reviews.months[String(i + 1)];
  if (!month) return null;
  return {
    kind: "review" as const,
    target: "ru" as const,
    selfCheck: month.selfCheck,
    title: ["Month " + (i + 1) + " review", "Итоги месяца " + (i + 1)] as Pair,
    goal: month.milestone,
    project: month.project,
    cards: course.lessons
      .filter((l) => l.month === i + 1)
      .map((l) => [forLearner(l.phrases[0][1]), l.phrases[0][0]] as Pair),
    skills: reviews.shared.skills,
    reflection:
      i === 0
        ? [...reviews.shared.monthOneReflection, ...reviews.shared.reflection]
        : reviews.shared.reflection,
  };
}

/** Answer key for the generated fill-in-the-blank items (server side only). */
export function russianAnswers(id: string) {
  return russianBlanks(id).answers;
}
