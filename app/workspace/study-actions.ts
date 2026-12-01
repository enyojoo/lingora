"use server";
import { journeyContext } from "../../lib/db/server";
import { unitContent } from "../../lib/course";
import { nextReview, ratings, type Rating } from "../../lib/study";
import { revalidatePath } from "next/cache";
export async function changeWord(
  journey: string,
  lesson: string,
  term: string,
  action: "save" | "remove" | Rating,
  previousDue?: string
) {
  const ctx = await journeyContext(journey),
    unit = unitContent(lesson, ctx?.reversed);
  if (
    !ctx ||
    ctx.teacher ||
    unit?.kind !== "lesson" ||
    !unit.material.words.some((w) => w[1] === term)
  )
    throw Error("Invalid vocabulary item");
  const table = ctx.db.from("vocabulary_reviews"),
    key = { journey_id: journey, lesson_id: lesson, term };
  if (action === "save") {
    const { error } = await table.insert(key);
    if (error && error.code !== "23505") throw Error("Save failed");
  } else if (action === "remove") {
    const { error } = await table.delete().match(key);
    if (error) throw Error("Remove failed");
  } else {
    if (!ratings.includes(action) || !previousDue)
      throw Error("Invalid rating");
    const { error } = await table
      .update({ due_at: nextReview(action, new Date()) })
      .match(key)
      .eq("due_at", previousDue);
    if (error) throw Error("Review failed");
  }
  revalidatePath("/workspace/" + journey + "/vocabulary");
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
