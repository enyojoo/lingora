"use server";
import { cookies } from "next/headers";
import { account, journeyContext } from "../../lib/db/server";
import { course, unitContent } from "../../lib/course";
import { revalidatePath } from "next/cache";
import { UI_MODE_COOKIE, parseStoredMode } from "../../lib/locale";
export async function saveStep(
  journey: string,
  unit: string,
  activity: string,
  revision: number,
  finish: boolean
) {
  const { db } = await account();
  const { data, error } = await db.rpc("save_progress", {
    journey,
    unit,
    activity,
    expected_revision: revision,
    finish,
  });
  if (error) throw Error("Save failed");
  return data as {
    saved: boolean;
    progress: {
      revision: number;
      activity_id: string;
      completed_at: string | null;
    };
  };
}
export async function writeNote(
  journey: string,
  unit: string,
  body: string,
  expectedOwner: string
) {
  const ctx = await journeyContext(journey);
  if (
    !ctx ||
    ctx.user.id !== expectedOwner ||
    !unitContent(unit) ||
    body.length > 8000
  )
    throw Error("Invalid note");
  const { db, user } = ctx;
  const key = { journey_id: journey, unit_id: unit, owner_id: user.id };
  if (!body.trim()) {
    const { error } = await db.from("private_notes").delete().match(key);
    if (error) throw Error("Delete failed");
    return;
  }
  const { data, error } = await db
    .from("private_notes")
    .update({ body })
    .match(key)
    .select("unit_id");
  if (error) throw Error("Save failed");
  if (!data?.length) {
    const inserted = await db.from("private_notes").insert({ ...key, body });
    if (inserted.error) throw Error("Save failed");
  }
}
export async function checkBlank(
  journey: string,
  id: string,
  index: number,
  answer: string
) {
  if (!(await journeyContext(journey))) throw Error("Access denied");
  const blank = course.lessons.find((l) => l.id === id)?.exercise[index];
  if (!blank || typeof answer !== "string" || !answer.trim()) return false;
  const norm = (v: string) =>
    v
      .trim()
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[.!?]$/, "");
  return norm(blank[1])
    .split(/\s*\/\s*/)
    .includes(norm(answer));
}
export async function preferences(form: FormData) {
  const { db, user } = await account();
  const mode = String(form.get("mode") || "");
  if (parseStoredMode(mode)) {
    const jar = await cookies();
    jar.set(UI_MODE_COOKIE, mode, {
      path: "/",
      maxAge: 60 * 60 * 24 * 400,
      sameSite: "lax",
    });
  }
  const { error } = await db
    .from("profiles")
    .update({
      display_name: form.get("display_name"),
      preferred_address: String(form.get("preferred_address")||"").trim(),
      interests: String(form.get("interests")||"").trim(),
      favourite_food: String(form.get("favourite_food")||"").trim(),
      learning_goal: String(form.get("learning_goal")||"").trim(),
      study_schedule: String(form.get("study_schedule")||"").trim(),
      preferred_minutes: Number(form.get("preferred_minutes")||45),
      mode: form.get("mode"),
      theme: form.get("theme"),
    })
    .eq("id", user.id);
  if (error) throw Error("Could not save preferences");
  revalidatePath("/workspace", "layout");
}
