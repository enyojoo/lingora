import "server-only";
import scenes from "../data/roleplay.v1.json";
import missions from "../data/guided-missions.v1.json";
import { extraWords, starterRu } from "../data/enrichment";
import { course, unitContent } from "./course";
import { buildRounds, type GuidedPersonal } from "./guided";
import { buildRoundsRu, russianLayer } from "./guided-ru";

function russianCourse(id: string, personal: GuidedPersonal) {
  const layer = russianLayer[id];
  const sourceId = id.replace("en-ru-", "ru-en-");
  const index = course.lessons.findIndex((l) => l.id === sourceId);
  if (!layer || index < 0) return null;
  const l = course.lessons[index];
  const prior = index > 0 ? course.lessons[index - 1].phrases[0] : null;
  const extra = extraWords[index - 12];
  const rounds = buildRoundsRu(id, {
    words: extra ? [...l.words, ["", extra[0], extra[1]]] : l.words,
    phrases: extra ? [...l.phrases, [extra[2], extra[3]]] : l.phrases,
    dialog: l.dialog,
    cards: l.cards,
    scene: scenes[sourceId as keyof typeof scenes] as [string, string],
    game: [l.game, l.gameRu],
    mission: missions[sourceId as keyof typeof missions] as unknown as {
      cue: [string, string];
      exit: [string, string];
    },
    starterRu,
    prior: prior as [string, string] | null,
    teacherWords: personal.teacherWords,
  });
  return { lesson: { title: layer.title, goal: layer.goal }, rounds };
}

export function guidedCourse(id: string, personal: GuidedPersonal = {}) {
  if (id.startsWith("en-ru-")) return russianCourse(id, personal);
  const lesson = unitContent(id);
  if (lesson?.kind !== "lesson") return null;
  const index = course.lessons.findIndex((l) => l.id === id);
  const prior = index > 0 ? course.lessons[index - 1].phrases[0] : null;
  return {
    lesson: { title: lesson.title, goal: lesson.goal },
    rounds: buildRounds(id, lesson, prior, personal),
  };
}
