"use server";
import { revalidatePath } from "next/cache";
import { getWorkspace } from "../../lib/workspace";
import { cleanDay, isMilestoneKind, STAGES } from "../../lib/couple";
import { dayIn } from "../../lib/today";

/** Postgres "no such table/column/function": the partner-page migration (026) has not been applied yet. */
const needsUpdate = (e: { code?: string } | null) =>
  e?.code === "42703" || e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST202" || e?.code === "PGRST204";

async function pair() {
  const { db, user, state } = await getWorkspace();
  if (!state?.space || !state.partner) throw Error("No partner yet");
  const zone = (await db.from("profiles").select("review_timezone").eq("id", user.id).maybeSingle()).data?.review_timezone || "UTC";
  return { db, space: state.space, today: dayIn(zone) };
}
const refresh = () => revalidatePath("/workspace/partner");
const clip = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** Saves the shared story: the day they started dating, where they are, and how they met. Every part is optional. */
export async function saveStory(form: FormData) {
  const { db, space, today } = await pair();
  const known = String(form.get("stage") ?? "");
  const stage = STAGES.some((s) => s[0] === known) ? known : known === "other" ? clip(form.get("stage_other"), 40) : "";
  const row = {
    space_id: space,
    started_on: cleanDay(form.get("started_on"), today, true),
    stage,
    how_met: String(form.get("how_met") ?? "").trim().slice(0, 500),
  };
  const { error } = await db.from("couple_story").upsert(row, { onConflict: "space_id" });
  if (error) throw Error(needsUpdate(error) ? "The database needs its latest update first." : "Could not save");
  refresh();
}

/** Adds a dated moment (first trip, moved in, ...), optionally tied to one of the pair's memories. */
export async function addMilestone(form: FormData) {
  const { db, space, today } = await pair();
  const kind = String(form.get("kind") ?? "");
  const day = cleanDay(form.get("happened_on"), today, true);
  const title = clip(form.get("title"), 80);
  if (!isMilestoneKind(kind) || !day) throw Error("Invalid milestone");
  if (kind === "custom" && !title) throw Error("Give it a name");
  const memory = String(form.get("memory_id") ?? "");
  const { error } = await db.from("couple_milestones").insert({
    space_id: space,
    kind,
    title,
    happened_on: day,
    memory_id: /^[0-9a-f-]{36}$/i.test(memory) ? memory : null,
  });
  if (error) throw Error(needsUpdate(error) ? "The database needs its latest update first." : "Could not save");
  refresh();
}

/** Changes a milestone's kind, name, day or linked memory. */
export async function updateMilestone(id: string, form: FormData) {
  const { db, space, today } = await pair();
  const kind = String(form.get("kind") ?? "");
  const day = cleanDay(form.get("happened_on"), today, true);
  const title = clip(form.get("title"), 80);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !isMilestoneKind(kind) || !day) throw Error("Invalid milestone");
  if (kind === "custom" && !title) throw Error("Give it a name");
  const memory = String(form.get("memory_id") ?? "");
  const { error } = await db
    .from("couple_milestones")
    .update({ kind, title, happened_on: day, memory_id: /^[0-9a-f-]{36}$/i.test(memory) ? memory : null })
    .eq("id", id)
    .eq("space_id", space);
  if (error) throw Error("Could not save");
  refresh();
}

export async function removeMilestone(id: string) {
  const { db, space } = await pair();
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw Error("Invalid milestone");
  const { error } = await db.from("couple_milestones").delete().eq("id", id).eq("space_id", space);
  if (error) throw Error("Could not remove");
  refresh();
}

/** Writes any reminders that are due into the bell. Returns how many were added (0 on an older database). */
export async function syncReminders(): Promise<number> {
  try {
    const { db } = await getWorkspace();
    const { data, error } = await db.rpc("sync_couple_reminders");
    return error || typeof data !== "number" ? 0 : data;
  } catch {
    return 0;
  }
}
