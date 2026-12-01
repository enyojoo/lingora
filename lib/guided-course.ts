import "server-only";
import { course, unitContent } from "./course";
import { buildRounds, type GuidedPersonal } from "./guided";

export function guidedCourse(id: string, personal: GuidedPersonal = {}) {
  const lesson = unitContent(id);
  if (lesson?.kind !== "lesson") return null;
  const index = course.lessons.findIndex((l) => l.id === id);
  const prior = index > 0 ? course.lessons[index - 1].phrases[0] : null;
  return { lesson, rounds: buildRounds(id, lesson, prior, personal) };
}