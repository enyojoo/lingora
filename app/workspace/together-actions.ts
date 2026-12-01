"use server";
import { createHash, randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { journeyContext } from "../../lib/db/server";
import {
  activities,
  buildDeck,
  imageFormat,
  imageLimit,
  type Activity,
} from "../../lib/discover";
import { visibleSession, type TogetherView } from "../../lib/session-view";
import { audioFormat, voiceLimit } from "../../lib/study";
import { lessonDeckFor } from "../../lib/lesson-deck";

async function room(journey: string) {
  const ctx = await journeyContext(journey);
  if (!ctx) throw Error("Journey unavailable");
  return ctx;
}
function activityOf(value: string): Activity {
  const found = activities.find(([id]) => id === value);
  if (!found) throw Error("Invalid activity");
  return found[0];
}
export async function openSession(
  journey: string,
  input: {
    activity: string;
    includeOptional?: boolean;
    cardId?: string;
    category?: string;
    level?: string;
    /** A lesson id: choose conversation cards that suit that lesson. */
    lesson?: string;
  }
) {
  const activity = activityOf(input.activity);
  const ctxForLesson = input.lesson ? await room(journey) : null;
  const linked =
    ctxForLesson && activity === "discover"
      ? lessonDeckFor(input.lesson!, ctxForLesson.reversed, String(randomInt(0, 1_000_000)), Boolean(input.includeOptional))
      : null;
  const ids = linked?.ids.length ? linked.ids : buildDeck(activity, {
    includeOptional: Boolean(input.includeOptional),
    category: input.category || undefined,
    level: input.level || undefined,
    only: input.cardId || undefined,
    limit: input.cardId ? 1 : 8,
    random: () => randomInt(0, 1_000_000) / 1_000_000,
  });
  if (!ids.length) throw Error("No cards match this round");
  const ctx = await room(journey);
  const { data, error } = await ctx.db.rpc("open_together", {
    journey,
    activity,
    cards: ids,
  });
  if (error || typeof data !== "string") throw Error("Could not open the session");
  redirect("/workspace/" + journey + "/together/" + data);
}
async function view(journey: string, session: string) {
  const ctx = await room(journey);
  const { data, error } = await ctx.db.rpc("together_view", { session });
  if (error || !data) throw Error("Could not reopen the session");
  return visibleSession(data as TogetherView);
}
export async function readSession(journey: string, session: string) {
  return view(journey, session);
}
async function change(
  journey: string,
  session: string,
  fn: string,
  args: Record<string, string | number | boolean>
) {
  const ctx = await room(journey);
  const { data, error } = await ctx.db.rpc(fn, args);
  const result = data as { ok?: boolean; view?: TogetherView } | null;
  if (error || !result?.view) throw Error("Could not update the session");
  return { ok: Boolean(result.ok), view: visibleSession(result.view) };
}
export async function lockSession(
  journey: string,
  session: string,
  expected: number,
  answer: string,
  guess: string
) {
  return change(journey, session, "lock_together", {
    session,
    expected,
    answer,
    guess,
  });
}
export async function revealSession(
  journey: string,
  session: string,
  expected: number
) {
  return change(journey, session, "reveal_together", { session, expected });
}
export async function moveSession(
  journey: string,
  session: string,
  expected: number,
  skip: boolean
) {
  return change(journey, session, "move_together", { session, expected, skip });
}
export async function finishSession(
  journey: string,
  session: string,
  expected: number
) {
  return change(journey, session, "finish_together", { session, expected });
}
export async function togglePrompt(journey: string, cardId: string) {
  if (!/^disc-\d{3}$/.test(cardId)) throw Error("Invalid card");
  const ctx = await room(journey);
  const existing = await ctx.db
    .from("saved_prompts")
    .select("card_id")
    .eq("journey_id", journey)
    .eq("card_id", cardId)
    .maybeSingle();
  if (existing.error) throw Error("Could not read saved cards");
  const result = existing.data
    ? await ctx.db
        .from("saved_prompts")
        .delete()
        .eq("journey_id", journey)
        .eq("card_id", cardId)
    : await ctx.db.from("saved_prompts").insert({ journey_id: journey, card_id: cardId });
  if (result.error) throw Error("Could not save this card");
  revalidatePath("/workspace/" + journey + "/together");
}
function cleanMemory(form: FormData) {
  const title = String(form.get("title") || "").trim();
  const body = String(form.get("body") || "").trim();
  if (!title || title.length > 160 || body.length > 4000)
    throw Error("Invalid memory");
  return { title, body };
}
export async function saveMemory(journey: string, form: FormData) {
  const { title, body } = cleanMemory(form);
  const ctx = await room(journey);
  const file = [form.get("photo"), form.get("voice")].filter(
    (item) => item instanceof File && item.size > 0
  ) as File[];
  if (file.length > 1) throw Error("Choose one photo or one recording");
  const attached = file[0];
  const bytes = attached ? new Uint8Array(await attached.arrayBuffer()) : null;
  const image = bytes ? imageFormat(bytes, attached.type) : null;
  const audio = bytes && !image ? audioFormat(bytes, attached.type) : null;
  if (attached && !image && !audio) throw Error("Unsupported file");
  if (audio && form.get("consent") !== "yes")
    throw Error("Recording needs an explicit choice to keep it");
  if (bytes && bytes.length > (image ? imageLimit : voiceLimit))
    throw Error("File is too large");
  const created = await ctx.db
    .from("memories")
    .insert({ journey_id: journey, title, body })
    .select("id")
    .single();
  if (created.error || !created.data) throw Error("Could not save the memory");
  const id = created.data.id as string;
  if (bytes && (image || audio)) {
    const path = [
      journey,
      ctx.user.id,
      id,
      createHash("sha256").update(bytes).digest("hex"),
    ].join("/");
    const uploaded = await ctx.db.storage
      .from("together-media")
      .upload(path, bytes, {
        contentType: image || audio || undefined,
        cacheControl: "0",
        upsert: false,
      });
    if (uploaded.error) throw Error("The words were saved. The file was not attached.");
    const linked = await ctx.db
      .from("memories")
      .update({ media_path: path, media_kind: image ? "image" : "audio" })
      .eq("id", id)
      .select("id");
    if (linked.error || !linked.data?.length)
      throw Error("The words were saved. The file was not attached.");
  }
  if (form.get("share") === "yes") {
    const shared = await ctx.db
      .from("memories")
      .update({ shared: true })
      .eq("id", id)
      .select("id");
    if (shared.error || !shared.data?.length)
      throw Error("Saved privately. Sharing did not finish.");
  }
  revalidatePath("/workspace/" + journey + "/memories");
  revalidatePath("/workspace/" + journey + "/together");
}
export async function updateMemory(journey: string, id: string, form: FormData) {
  const { title, body } = cleanMemory(form);
  const ctx = await room(journey);
  const { data, error } = await ctx.db
    .from("memories")
    .update({ title, body })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) throw Error("Could not update the memory");
  revalidatePath("/workspace/" + journey + "/memories");
}
export async function shareMemory(journey: string, id: string, shared: boolean) {
  const ctx = await room(journey);
  const { data, error } = await ctx.db
    .from("memories")
    .update({ shared })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) throw Error("Could not change sharing");
  revalidatePath("/workspace/" + journey + "/memories");
}
export async function removeMemory(journey: string, id: string) {
  const ctx = await room(journey);
  // The memory's files live under the journey it was saved in, which may not be the one open now (roles can swap).
  const found = await ctx.db.from("memories").select("journey_id").eq("id", id).maybeSingle();
  const home = (found.data?.journey_id as string | undefined) ?? journey;
  const bucket = ctx.db.storage.from("together-media");
  const prefix = [home, ctx.user.id, id].join("/");
  const listed = await bucket.list(prefix, { limit: 100 });
  if (listed.error) throw Error("Could not delete the memory");
  if (listed.data.length) {
    const removed = await bucket.remove(
      listed.data.map((file) => prefix + "/" + file.name)
    );
    if (removed.error) throw Error("Could not delete the attached file");
  }
  const { data, error } = await ctx.db
    .from("memories")
    .delete()
    .eq("id", id)
    .select("id");
  if (error || !data?.length) throw Error("Could not delete the memory");
  for (const j of new Set([journey, home])) revalidatePath("/workspace/" + j + "/memories");
}
