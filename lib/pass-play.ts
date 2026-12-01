export type Seat = "a" | "b";
export type LocalPhase = "write" | "cover" | "reveal" | "done";
export type LocalRound = {
  ids: string[];
  index: number;
  phase: LocalPhase;
  turn: Seat;
  answers: Partial<Record<Seat, string>>;
  guesses: Partial<Record<Seat, string>>;
  answered: number;
  skipped: number;
};
export type Presentation =
  | {
      phase: "write";
      seat: Seat;
      index: number;
      total: number;
      cardId: string;
    }
  | { phase: "cover"; index: number; total: number; cardId: string }
  | {
      phase: "reveal";
      index: number;
      total: number;
      cardId: string;
      answers: Record<Seat, string>;
      guesses: Record<Seat, string>;
    }
  | { phase: "done"; answered: number; skipped: number };

export function startRound(ids: string[]): LocalRound {
  if (!ids.length) throw Error("Choose at least one card");
  return {
    ids,
    index: 0,
    phase: "write",
    turn: "a",
    answers: {},
    guesses: {},
    answered: 0,
    skipped: 0,
  };
}
export function presentation(round: LocalRound): Presentation {
  if (round.phase === "done")
    return { phase: "done", answered: round.answered, skipped: round.skipped };
  const cardId = round.ids[round.index];
  if (round.phase === "cover")
    return { phase: "cover", index: round.index, total: round.ids.length, cardId };
  if (round.phase === "write")
    return {
      phase: "write",
      seat: round.turn,
      index: round.index,
      total: round.ids.length,
      cardId,
    };
  return {
    phase: "reveal",
    index: round.index,
    total: round.ids.length,
    cardId,
    answers: {
      a: round.answers.a || "",
      b: round.answers.b || "",
    },
    guesses: {
      a: round.guesses.a || "",
      b: round.guesses.b || "",
    },
  };
}
export function lockLocal(
  round: LocalRound,
  seat: Seat,
  answer: string,
  guess = ""
) {
  const value = answer.trim();
  const predicted = guess.trim();
  if (
    round.phase !== "write" ||
    round.turn !== seat ||
    !value ||
    value.length > 2000 ||
    predicted.length > 2000
  )
    throw Error("This answer cannot be locked yet");
  const answers = { ...round.answers, [seat]: value };
  const guesses = predicted ? { ...round.guesses, [seat]: predicted } : round.guesses;
  if (seat === "a")
    return { ...round, answers, guesses, phase: "cover" as const, turn: "b" as const };
  return { ...round, answers, guesses, phase: "reveal" as const };
}
export function liftCover(round: LocalRound) {
  if (round.phase !== "cover") throw Error("Pass the device first");
  return { ...round, phase: "write" as const };
}
function advance(round: LocalRound, answered: boolean): LocalRound {
  const index = round.index + 1;
  const tally = {
    answered: round.answered + (answered ? 1 : 0),
    skipped: round.skipped + (answered ? 0 : 1),
  };
  if (index >= round.ids.length)
    return {
      ...round,
      ...tally,
      index,
      phase: "done",
      turn: "a",
      answers: {},
      guesses: {},
    };
  return {
    ...round,
    ...tally,
    index,
    phase: "write",
    turn: "a",
    answers: {},
    guesses: {},
  };
}
export function skipLocal(round: LocalRound) {
  if (round.phase === "done" || round.phase === "reveal")
    throw Error("This card is already open");
  return advance(round, false);
}
export function nextLocal(round: LocalRound) {
  if (round.phase !== "reveal") throw Error("Reveal both answers first");
  return advance(round, true);
}
export function stopLocal(round: LocalRound) {
  if (round.phase === "done") return round;
  return {
    ...round,
    phase: "done" as const,
    answers: {},
    guesses: {},
    skipped: round.skipped + (round.phase === "reveal" ? 0 : 1),
  };
}
