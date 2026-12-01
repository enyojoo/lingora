import "server-only";
import { discover } from "./discover";
import { unitContent } from "./course";
import { lessonCards } from "./lesson-cards";

/** Conversation cards that suit one lesson, using that lesson's words and the two before it. Null for a non-lesson id. */
export function lessonDeckFor(lessonId: string, reversed: boolean, seed: string, includeOptional = false) {
  const unit = unitContent(lessonId, reversed);
  if (unit?.kind !== "lesson") return null;
  const number = Number(lessonId.slice(-3));
  const prefix = lessonId.slice(0, 6);
  const earlier = [number - 1, number - 2]
    .filter((n) => n >= 1)
    .flatMap((n) => {
      const before = unitContent(prefix + String(n).padStart(3, "0"), reversed);
      return before?.kind === "lesson" ? before.material.words.map((w) => w[1]) : [];
    });
  return lessonCards({
    cards: discover.cards,
    lessonWords: unit.material.words.map((w) => w[1]),
    earlierWords: earlier,
    month: unit.month,
    target: unit.target,
    kinds: ["open"],
    seed,
    includeOptional,
  });
}
