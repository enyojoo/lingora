"use server";
import { cookies } from "next/headers";
import { account, journeyContext } from "../../lib/db/server";
import { course, unitContent } from "../../lib/course";
import { normaliseRu, russianAnswers } from "../../lib/ru-course";
import { revalidatePath } from "next/cache";
import { cleanBirthday } from "../../lib/couple";
import { UI_MODE_COOKIE, parseStoredMode } from "../../lib/locale";
import { randomBytes, createHash } from "node:crypto";
import { adminClient } from "../../lib/db/admin";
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
  if (id.startsWith("en-ru-")) {
    const solution = russianAnswers(id)[index];
    return Boolean(solution && typeof answer === "string" && normaliseRu(answer) === normaliseRu(solution));
  }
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
  const text = (key: string, max: number) =>
    String(form.get(key) ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const mode = parseStoredMode(String(form.get("mode") || "")) ?? "ru";
  const theme = ["auto", "light", "dark"].includes(String(form.get("theme"))) ? String(form.get("theme")) : "auto";
  const minutes = Number(form.get("preferred_minutes")) === 30 ? 30 : 45;
  const jar = await cookies();
  jar.set(UI_MODE_COOKIE, mode, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  const { error } = await db
    .from("profiles")
    .update({
      display_name: text("display_name", 80),
      preferred_address: text("preferred_address", 80),
      interests: text("interests", 180),
      favourite_food: text("favourite_food", 80),
      learning_goal: text("learning_goal", 180),
      study_schedule: text("study_schedule", 120),
      preferred_minutes: minutes,
      mode,
      theme,
    })
    .eq("id", user.id);
  if (error) throw Error("Could not save preferences");
  const share = form.get("share_presence");
  if (share === "yes" || share === "no")
    await db.from("profiles").update({ share_presence: share === "yes" }).eq("id", user.id);
  const progress = form.get("share_progress");
  // Ignored on databases that have not applied the teacher-view migration yet.
  if (progress === "yes" || progress === "no")
    await db.from("profiles").update({ share_progress: progress === "yes" }).eq("id", user.id);
  // Birthday: day and month, the year only if given. Left empty it is cleared. Ignored before migration 026.
  if (form.has("birth_month")) {
    const birthday = cleanBirthday(form.get("birth_month"), form.get("birth_day"), form.get("birth_year"));
    // Something was picked but it is not a real day (30 February): say so instead of quietly clearing it.
    if (!birthday && (form.get("birth_month") || form.get("birth_day"))) throw Error("Invalid birthday");
    await db
      .from("profiles")
      .update({
        birth_month: birthday?.month ?? null,
        birth_day: birthday?.day ?? null,
        birth_year: birthday?.year ?? null,
        share_birthday: form.get("share_birthday") !== "no",
      })
      .eq("id", user.id);
  }
  const native = String(form.get("native") ?? "");
  // Allowed only until a partner joins; the database refuses afterwards.
  if (native === "en" || native === "ru") await db.rpc("set_native_language", { lang: native });
  revalidatePath("/workspace", "layout");
}

export async function setWorkspaceLanguage(mode: string) {
  const parsed = parseStoredMode(mode);
  if (!parsed) throw Error("Invalid language");
  const { db, user } = await account();
  const jar = await cookies();
  jar.set(UI_MODE_COOKIE, parsed, {
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
    sameSite: "lax",
  });
  const { error } = await db.from("profiles").update({ mode: parsed }).eq("id", user.id);
  if (error) throw Error("Could not save language");
  revalidatePath("/workspace", "layout");
}

export async function touchPresence() {
  const { db } = await account();
  // Ignored on databases that have not applied the presence migration yet.
  await db.rpc("touch_presence");
}

export async function chooseRole(role: "teach" | "learn") {
  const { db } = await account();
  const { error } = await db.rpc("choose_role", { role });
  if (error) throw Error(/partner required|no course/.test(error.message) ? error.message : "Could not change role");
  revalidatePath("/workspace", "layout");
}

/** Creates a single-use invitation link bound to the partner's email. Shown once, stored only as a hash. */
export async function invitePartner(email: string) {
  const { db } = await account();
  const ticket = randomBytes(32).toString("hex");
  const { error } = await db.rpc("invite_partner", {
    partner_email: email,
    ticket_hash: createHash("sha256").update(ticket).digest("hex"),
    valid_until: new Date(Date.now() + 7 * 86400000).toISOString(),
  });
  if (error) throw Error(/invalid email|already joined/.test(error.message) ? error.message : "Could not create invitation");
  revalidatePath("/workspace", "layout");
  return {
    link: (process.env.LINGORA_SITE_URL || "http://127.0.0.1:3000") + "/join?ticket=" + ticket,
  };
}

export async function cancelInvite() {
  const { db } = await account();
  const { error } = await db.rpc("cancel_partner_invite");
  if (error) throw Error("Could not cancel invitation");
  revalidatePath("/workspace", "layout");
}

export async function setNativeLanguage(lang: "en" | "ru") {
  const { db } = await account();
  const { error } = await db.rpc("ensure_workspace", { native: lang });
  if (error) throw Error("Could not save language");
  const changed = await db.rpc("set_native_language", { lang });
  if (changed.error) throw Error("Could not save language");
  revalidatePath("/workspace", "layout");
}

type Removal = { partner: boolean; journeys?: string[]; progress?: number; notes?: number; memories?: number; assignments?: number };

/** Counts shown to the owner before they end a pairing. */
export async function removalSummary() {
  const { db } = await account();
  const { data, error } = await db.rpc("partner_removal_summary");
  if (error) throw Error("Could not read the pairing");
  const r = data as Removal;
  return {
    partner: r.partner,
    progress: r.progress ?? 0,
    notes: r.notes ?? 0,
    memories: r.memories ?? 0,
    assignments: r.assignments ?? 0,
  };
}

async function purgeFiles(bucket: string, prefix: string, admin: NonNullable<ReturnType<typeof adminClient>>) {
  const files: string[] = [];
  const walk = async (path: string) => {
    const { data } = await admin.storage.from(bucket).list(path, { limit: 1000 });
    for (const item of data ?? []) {
      if (item.id) files.push(path + "/" + item.name);
      else await walk(path + "/" + item.name);
    }
  };
  await walk(prefix);
  for (let i = 0; i < files.length; i += 100)
    await admin.storage.from(bucket).remove(files.slice(i, i + 100));
}

/**
 * Ends the pairing. Deletes both learning directions and everything attached to them. Anything
 * Always requires the owner to type REMOVE. Private files are removed from storage too.
 */
export async function removePartner(confirmation: string) {
  const { db } = await account();
  const { data, error } = await db.rpc("partner_removal_summary");
  if (error) throw Error("Could not read the pairing");
  const summary = data as Removal;
  if (!summary.partner) throw Error("There is no partner to remove");
  // Always required: this ends a real pairing for both people.
  if (confirmation.trim() !== "REMOVE") throw Error("Confirmation required");
  const removed = await db.rpc("remove_partner");
  if (removed.error) throw Error("Could not remove the partner");
  // Best effort: database rows are already gone, so a storage hiccup must not undo the removal.
  let cleaned = true;
  const admin = adminClient();
  if (admin) {
    try {
      for (const journey of summary.journeys ?? [])
        for (const bucket of ["lesson-voice", "together-media"]) await purgeFiles(bucket, journey, admin);
    } catch {
      cleaned = false;
    }
  } else if ((summary.memories ?? 0) + (summary.assignments ?? 0) > 0) {
    cleaned = false;
  }
  revalidatePath("/workspace", "layout");
  return { cleaned };
}

const photoType = (b: Uint8Array) =>
  b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    ? { mime: "image/jpeg", ext: "jpg" }
    : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
      ? { mime: "image/png", ext: "png" }
      : b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP"
        ? { mime: "image/webp", ext: "webp" }
        : null;

/** Saves the caller's profile photo (the browser already cropped and shrank it). */
export async function savePhoto(form: FormData) {
  const { db, user } = await account();
  const file = form.get("photo");
  if (!(file instanceof Blob) || file.size < 100 || file.size > 400_000) throw Error("Invalid photo");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = photoType(bytes);
  if (!kind) throw Error("Unsupported image");
  const before = await db.from("profiles").select("avatar_path").eq("id", user.id).single();
  const path = user.id + "/" + Date.now() + "." + kind.ext;
  const uploaded = await db.storage.from("profile-photos").upload(path, bytes, { contentType: kind.mime });
  if (uploaded.error) throw Error("Could not upload the photo");
  const saved = await db.from("profiles").update({ avatar_path: path }).eq("id", user.id);
  if (saved.error) {
    await db.storage.from("profile-photos").remove([path]);
    throw Error("Could not save the photo");
  }
  const old = before.data?.avatar_path;
  if (old && old !== path) await db.storage.from("profile-photos").remove([old]);
  revalidatePath("/workspace", "layout");
}

export async function removePhoto() {
  const { db, user } = await account();
  const { data } = await db.from("profiles").select("avatar_path").eq("id", user.id).single();
  const cleared = await db.from("profiles").update({ avatar_path: null }).eq("id", user.id);
  if (cleared.error) throw Error("Could not remove the photo");
  if (data?.avatar_path) await db.storage.from("profile-photos").remove([data.avatar_path]);
  revalidatePath("/workspace", "layout");
}
