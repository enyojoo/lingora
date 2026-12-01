export type TogetherView = {
  id: string;
  activity: string;
  cardIds: string[];
  position: number;
  phase: "answering" | "revealed" | "done";
  revision: number;
  mine: { answer: string; guess: string } | null;
  partnerLocked: boolean;
  entries: { userId: string; answer: string; guess: string }[] | null;
};
export function visibleSession(input: TogetherView): TogetherView {
  const phase = input.phase;
  if (phase !== "answering" && phase !== "revealed" && phase !== "done")
    throw Error("Session unavailable");
  return {
    id: input.id,
    activity: input.activity,
    cardIds: [...input.cardIds],
    position: input.position,
    phase,
    revision: input.revision,
    mine: input.mine
      ? { answer: input.mine.answer, guess: input.mine.guess || "" }
      : null,
    partnerLocked: Boolean(input.partnerLocked),
    entries:
      phase === "revealed"
        ? (input.entries || []).map((entry) => ({
            userId: entry.userId,
            answer: entry.answer,
            guess: entry.guess || "",
          }))
        : null,
  };
}
