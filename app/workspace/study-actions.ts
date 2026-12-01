"use server";
import { journeyContext } from "../../lib/db/server";
import { unitContent } from "../../lib/course";
import { afterMistake, newWord, ratings, scheduleReview, type Rating } from "../../lib/study";
import { revalidatePath } from "next/cache";
/** Postgres "undefined column": the adaptive review migration (020) has not been applied yet. */
const noColumn = (error: { code?: string } | null) => error?.code === "42703";

async function ownWord(journey: string, lesson: string, term: string) {
  const ctx = await journeyContext(journey),
    unit = unitContent(lesson, ctx?.reversed);
  if (
    !ctx ||
    ctx.teacher ||
    unit?.kind !== "lesson" ||
    !unit.material.words.some((w) => w[1] === term)
  )
    throw Error("Invalid vocabulary item");
  return {
    ctx,
    table: ctx.db.from("vocabulary_reviews"),
    key: { journey_id: journey, lesson_id: lesson, term },
  };
}

export async function changeWord(
  journey: string,
  lesson: string,
  term: string,
  action: "save" | "remove" | Rating,
  previousDue?: string
) {
  const { ctx, table, key } = await ownWord(journey, lesson, term);
  if (action === "save") {
    const { error } = await table.insert(key);
    if (error && error.code !== "23505") throw Error("Save failed");
  } else if (action === "remove") {
    const { error } = await table.delete().match(key);
    if (error) throw Error("Remove failed");
  } else {
    if (!ratings.includes(action) || !previousDue)
      throw Error("Invalid rating");
    // The word's own history decides the next gap: forgotten words return soon, known words drift away.
    let word = { ...newWord };
    const found = await ctx.db.from("vocabulary_reviews").select("streak,lapses").match(key).maybeSingle();
    if (found.data) word = { streak: found.data.streak, lapses: found.data.lapses };
    else if (found.error && !noColumn(found.error)) throw Error("Review failed");
    const next = scheduleReview(word, action, new Date());
    let { error } = await table
      .update({ due_at: next.due_at, streak: next.streak, lapses: next.lapses, last_reviewed_at: new Date().toISOString() })
      .match(key)
      .eq("due_at", previousDue);
    // A database without the adaptive columns still gets the new due date.
    if (noColumn(error))
      ({ error } = await table.update({ due_at: next.due_at }).match(key).eq("due_at", previousDue));
    if (error) throw Error("Review failed");
  }
  revalidatePath("/workspace/" + journey + "/vocabulary");
}

/**
 * A mistake in a game or a match puts the word in the learner's review (if it was not there) and brings it
 * back in ten minutes. Never shown to the learner as an error: it is a quiet side effect of playing.
 */
export async function noteMistake(journey: string, lesson: string, term: string) {
  const { ctx, table, key } = await ownWord(journey, lesson, term);
  const now = new Date();
  const found = await ctx.db.from("vocabulary_reviews").select("due_at,streak,lapses").match(key).maybeSingle();
  const legacy = noColumn(found.error);
  if (found.error && !legacy) throw Error("Could not note the mistake");
  // Without the adaptive columns, still find the word by its due date so it can be brought forward.
  const word = legacy
    ? ((await ctx.db.from("vocabulary_reviews").select("due_at").match(key).maybeSingle()).data as { due_at: string; streak?: number; lapses?: number } | null)
    : (found.data ?? null);
  const next = afterMistake(word ? { streak: word.streak ?? 0, lapses: word.lapses ?? 0 } : null, now, word?.due_at);
  if (!word) {
    const row = legacy ? { ...key, due_at: next.due_at } : { ...key, due_at: next.due_at, source: "mistake" };
    const { error } = await table.insert(row);
    if (error && error.code !== "23505") throw Error("Could not note the mistake");
    return;
  }
  const { error } = await table
    .update(legacy ? { due_at: next.due_at } : { due_at: next.due_at, streak: next.streak })
    .match(key);
  if (error) throw Error("Could not note the mistake");
}

export async function reviewTimezone(journey: string, zone: string) {
  const ctx = await journeyContext(journey);
  if (!ctx || ctx.teacher || zone.length > 100) throw Error("Invalid timezone");
  new Intl.DateTimeFormat("en", { timeZone: zone }).format();
  const { error } = await ctx.db
    .from("profiles")
    .update({ review_timezone: zone })
    .eq("id", ctx.user.id);
  if (error) throw Error("Could not save timezone");
  revalidatePath("/workspace/" + journey + "/vocabulary");
}
