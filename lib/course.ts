import "server-only";
import scenes from "../data/roleplay.v1.json";
import { course } from "./course-data";
import { monthly } from "./monthly";
import { russianLessonUnit, russianReviewUnit } from "./ru-course";
import { extraWords, weekGrammar, starterRu } from "../data/enrichment";
import translations from "../data/exercise-ru.v1.json";
import { projects } from "./activities";
import type { Pair, Triple } from "../app/activities";
export { course };
function englishUnit(id: string) {
  const l = course.lessons.find((l) => l.id === id);
  if (l) {
    const extra = extraWords[l.legacyIndex - 12];
    const words: Triple[] = [...l.words];
    if (extra) words.push(["", extra[0], extra[1]]);
    const phrases: Pair[] = [...l.phrases];
    if (extra) phrases.push([extra[2], extra[3]]);
    return {
      kind: "lesson" as const,
      target: "en" as "en" | "ru",
      month: l.month,
      title: [l.title, l.ru] as Pair,
      goal: (l.legacyIndex >= 12
        ? [l.game, l.gameRu]
        : [l.goal, l.goalRu]) as Pair,
      material: {
        words,
        phrases,
        dialog: l.dialog,
        cards: l.cards.map(
          ([a, b, c]) => [a, b, c + " / " + starterRu[c]] as Triple
        ),
        game: l.game,
        gameRu: l.gameRu,
        home: l.home,
        homeRu: l.homeRu,
      },
      supplement:
        l.id === "ru-en-004"
          ? course.numbers.map(([n, en]) => [String(n), en])
          : l.id === "ru-en-010"
          ? course.colors.map(([en, ru]) => [en, ru])
          : l.id === "ru-en-012"
          ? course.traditions
          : [],
      grammar: weekGrammar[l.week - 1],
      scene: scenes[l.id as keyof typeof scenes] as Pair,
      questions: l.exercise.map(
        ([q], i) =>
          [
            q.replace(/ \([^)]*\)$/, ""),
            translations[l.id as keyof typeof translations][i],
          ] as Pair
      ),
      level: course.months[l.month - 1][2],
    };
  }
  const m = /^review-0([1-6])$/.exec(id);
  if (!m) return null;
  const i = Number(m[1]) - 1;
  return {
    kind: "review" as const,
    target: "en" as "en" | "ru",
    selfCheck: monthly[i] as unknown as Pair[],
    title: ["Month " + (i + 1) + " review", "Итоги месяца " + (i + 1)] as Pair,
    goal: course.milestones[i],
    project: projects[i],
    cards: course.lessons
      .filter((l) => l.month === i + 1)
      .map((l) => l.phrases[0]),
    skills: course.skills,
    reflection:
      i === 0
        ? [...course.monthOneReflection, ...course.reflection]
        : course.reflection,
  };
}
export type Unit = NonNullable<ReturnType<typeof englishUnit>>;
/** Lessons en-ru-NNN (and reviews of an en→ru journey) are mirrored: pairs are [Russian, English]. */
export function unitContent(id: string, reversed = false): Unit | null {
  if (id.startsWith("en-ru-")) return russianLessonUnit(id) as unknown as Unit | null;
  if (reversed && /^review-0[1-6]$/.test(id))
    return russianReviewUnit(Number(id.slice(-1)) - 1) as unknown as Unit | null;
  return englishUnit(id);
}
