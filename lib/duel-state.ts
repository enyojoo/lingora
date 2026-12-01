import type { GameKind, Lang } from "./word-game.ts";

export type DuelPhase = "answering" | "revealed" | "done";

/** What the database says about a round, read defensively. Includes the seed and word list the server needs. */
export type DuelRow = {
  id: string;
  lesson: string;
  game: GameKind;
  seed: string;
  words: number[];
  host: string;
  position: number;
  total: number;
  phase: DuelPhase;
  revision: number;
  streak: number;
  best: number;
  bothRight: number;
  mine: number | null;
  partnerLocked: boolean;
  answer: number | null;
  theirs: number | null;
};

const int = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : fallback);
const choice = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 3 ? Math.trunc(v) : null);

export function parseDuelRow(json: unknown): DuelRow | null {
  if (!json || typeof json !== "object") return null;
  const j = json as Record<string, unknown>;
  if (typeof j.id !== "string" || typeof j.lesson !== "string" || typeof j.seed !== "string") return null;
  if (j.game !== "dash" && j.game !== "find" && j.game !== "listen") return null;
  if (j.phase !== "answering" && j.phase !== "revealed" && j.phase !== "done") return null;
  const words = Array.isArray(j.words) ? j.words.filter((w): w is number => typeof w === "number") : [];
  if (words.length < 2) return null;
  return {
    id: j.id,
    lesson: j.lesson,
    game: j.game,
    seed: j.seed,
    words,
    host: typeof j.host === "string" ? j.host : "",
    position: int(j.position),
    total: int(j.total, words.length),
    phase: j.phase,
    revision: int(j.revision, 1),
    streak: int(j.streak),
    best: int(j.best),
    bothRight: int(j.bothRight),
    mine: choice(j.mine),
    partnerLocked: j.partnerLocked === true,
    answer: choice(j.answer),
    theirs: choice(j.theirs),
  };
}

/** What a phone gets: no seed, no word list, no answer key before the reveal. */
export type DuelQuestion = {
  prompt: string;
  promptLang: Lang;
  hear?: string;
  options: string[];
  optionLang: Lang;
};
export type DuelState = {
  id: string;
  lesson: string;
  game: GameKind;
  position: number;
  total: number;
  phase: DuelPhase;
  revision: number;
  streak: number;
  best: number;
  bothRight: number;
  mine: number | null;
  partnerLocked: boolean;
  answer: number | null;
  theirs: number | null;
  question: DuelQuestion | null;
  /** The word and its translation, shown after the reveal. */
  reveal: string | null;
  /** The correct language for audio and prompts. */
  target: Lang;
};

/** How the round just went for the pair, for the message under the answers. */
export function revealOutcome(s: Pick<DuelState, "answer" | "mine" | "theirs">): "both" | "me" | "them" | "none" {
  if (s.answer === null) return "none";
  const me = s.mine === s.answer;
  const them = s.theirs === s.answer;
  return me && them ? "both" : me ? "me" : them ? "them" : "none";
}

/** True when a newer view should replace what is on screen (never go backwards). */
export function isNewer(current: DuelState | null, incoming: DuelState): boolean {
  if (!current) return true;
  if (incoming.id !== current.id) return true;
  if (incoming.revision !== current.revision) return incoming.revision > current.revision;
  // Same step: take the incoming view when it knows more (the partner answered, or my answer was saved).
  return (
    (incoming.mine !== null && current.mine === null) ||
    (incoming.partnerLocked && !current.partnerLocked)
  );
}
