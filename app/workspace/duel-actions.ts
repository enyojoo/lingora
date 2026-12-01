"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { journeyContext } from "../../lib/db/server";
import { course, unitContent } from "../../lib/course";
import { parseDuelRow, type DuelRow, type DuelState } from "../../lib/duel-state";
import { duelDeck, duelQuestion, seeded, usableWords, type GameKind, type WordTriple } from "../../lib/word-game";

const games: GameKind[] = ["dash", "find", "listen"];

/** The words a lesson's quiz uses, plus wrong-answer words from the rest of its month. Same on every call. */
function source(lessonId: string, reversed: boolean) {
  const unit = unitContent(lessonId, reversed);
  if (unit?.kind !== "lesson") return null;
  const pool: WordTriple[] = [];
  for (const l of course.lessons.filter((x) => x.month === unit.month)) {
    const id = reversed ? l.id.replace("ru-en-", "en-ru-") : l.id;
    if (id === lessonId) continue;
    const other = unitContent(id, reversed);
    if (other?.kind === "lesson") pool.push(...other.material.words);
  }
  return { target: unit.target, usable: usableWords(unit.material.words), pool };
}

/** Turns the database's row into what a phone may see: the question for this step, never the key early. */
function present(row: DuelRow, reversed: boolean): DuelState {
  const src = source(row.lesson, reversed);
  const q = src && row.phase !== "done" ? duelQuestion(row.game, src.usable, src.pool, src.target, row.seed, row.words, row.position) : null;
  return {
    id: row.id,
    lesson: row.lesson,
    game: row.game,
    position: row.position,
    total: row.total,
    phase: row.phase,
    revision: row.revision,
    streak: row.streak,
    best: row.best,
    bothRight: row.bothRight,
    mine: row.mine,
    partnerLocked: row.partnerLocked,
    answer: row.answer,
    theirs: row.theirs,
    question: q ? { prompt: q.prompt, promptLang: q.promptLang, hear: q.hear, options: q.options, optionLang: q.optionLang } : null,
    reveal: q && row.phase === "revealed" ? q.reveal : null,
    target: src?.target ?? "en",
  };
}

async function room(journey: string) {
  const ctx = await journeyContext(journey);
  if (!ctx) throw Error("Journey unavailable");
  return ctx;
}

/** Starts a two-phone round on a lesson's words and opens it for this player; the partner joins from their own phone. */
export async function openDuel(journey: string, lesson: string, game: string) {
  const ctx = await room(journey);
  if (!games.includes(game as GameKind)) throw Error("Invalid game");
  if (!ctx.journey.learner_id || !ctx.journey.teacher_id) throw Error("Both partners are needed");
  const src = source(lesson, ctx.reversed);
  if (!src || src.usable.length < 4) throw Error("This lesson has too few words");
  const seed = randomUUID().replace(/-/g, "").slice(0, 16);
  const deck = duelDeck(src.usable.length, seeded(seed));
  // The answer key is worked out here and stored where players cannot read it before the reveal.
  const key = deck.map((_, p) => duelQuestion(game as GameKind, src.usable, src.pool, src.target, seed, deck, p)!.answer);
  const { data, error } = await ctx.db.rpc("open_duel", { journey, lesson, game, seed, words: deck, key });
  if (error || typeof data !== "string") throw Error("Could not open the round");
  redirect("/workspace/" + journey + "/games/duel/" + data);
}

async function viewOf(journey: string, session: string, call: (db: Awaited<ReturnType<typeof room>>["db"]) => PromiseLike<{ data: unknown; error: unknown }>) {
  const ctx = await room(journey);
  const { data, error } = await call(ctx.db);
  const wrapped = data as { view?: unknown } | null;
  const row = parseDuelRow(wrapped && typeof wrapped === "object" && "view" in wrapped ? wrapped.view : data);
  if (error || !row) throw Error("Could not read the round");
  return present(row, ctx.reversed);
}

export async function readDuel(journey: string, session: string): Promise<DuelState> {
  return viewOf(journey, session, (db) => db.rpc("duel_view", { session }));
}
export async function answerDuel(journey: string, session: string, revision: number, choice: number): Promise<DuelState> {
  return viewOf(journey, session, (db) => db.rpc("duel_answer", { session, expected: revision, choice }));
}
export async function nextDuel(journey: string, session: string, revision: number): Promise<DuelState> {
  return viewOf(journey, session, (db) => db.rpc("duel_next", { session, expected: revision }));
}
export async function endDuel(journey: string, session: string): Promise<DuelState> {
  return viewOf(journey, session, (db) => db.rpc("duel_end", { session }));
}
