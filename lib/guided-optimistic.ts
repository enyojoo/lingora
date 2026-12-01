import type { LessonState, Round } from "./guided.ts";

/** Rounds that apply to a session length: the 30 minute lesson skips the "extra" rounds. */
export function routeFor(rounds: Round[], minutes: 30 | 45): Round[] {
  return rounds.filter((r) => !r.extra || minutes === 45);
}

export const freshLesson = (minutes: 30 | 45, first: string): LessonState => ({
  revision: 0,
  minutes,
  round_id: first,
  results: {},
  social: "alone",
  teacher_leads: false,
  finished: false,
  started: false,
});

type Who = { teacher: boolean; minutes: 30 | 45; resumeStage: string | null };

/**
 * What the lesson will look like once the server accepts an action, so the screen can show it at once.
 * This mirrors the `guided_move` database function (supabase/migrations/202612010008_guided_lessons.sql):
 * who may do what, how rounds advance, and when a lesson ends. It returns null when the server would refuse.
 * The server stays the authority: its answer replaces this prediction as soon as it arrives.
 */
export function predictMove(
  state: LessonState | null,
  rounds: Round[],
  action: string,
  who: Who
): LessonState | null {
  const base = state ?? freshLesson(who.minutes, rounds[0].id);
  const s: LessonState = { ...base, results: { ...base.results } };
  const { teacher } = who;

  if (action === "invite") {
    if (s.social !== "alone") return null;
    s.social = teacher ? "offer" : "invite";
  } else if (action === "accept") {
    if (!((teacher && s.social === "invite") || (!teacher && s.social === "offer"))) return null;
    s.social = "joined";
  } else if (action === "leave") {
    s.social = "alone";
    s.teacher_leads = false;
  } else if (action === "handover") {
    if (teacher || s.social !== "joined") return null;
    s.teacher_leads = !s.teacher_leads;
  } else if (action === "begin") {
    if (teacher || (s.started && !s.finished)) return null;
    const route = routeFor(rounds, who.minutes);
    // A lesson that was started before and not finished resumes at the stage it reached.
    const resume = !s.finished && who.resumeStage ? route.find((r) => r.stage === who.resumeStage) : undefined;
    s.minutes = who.minutes;
    s.started = true;
    s.finished = false;
    s.round_id = (resume ?? route[0]).id;
    s.results = {};
  } else if (action === "done" || action === "skipped") {
    const mayAct = (teacher && s.social === "joined" && s.teacher_leads) || (!teacher && !s.teacher_leads);
    if (!s.started || s.finished || !mayAct) return null;
    const route = routeFor(rounds, s.minutes);
    const at = route.findIndex((r) => r.id === s.round_id);
    if (at < 0) return null;
    const destination = route[at + 1]?.id ?? "end";
    // Only the learner, on the last (reflection) round, can finish a lesson.
    if (destination === "end" && (teacher || s.round_id.split(".")[0] !== "reflection")) return null;
    s.results[s.round_id] = action;
    if (destination === "end") {
      s.finished = true;
      s.teacher_leads = false;
      s.social = "alone";
    } else s.round_id = destination;
  } else return null;

  s.revision += 1;
  return s;
}
