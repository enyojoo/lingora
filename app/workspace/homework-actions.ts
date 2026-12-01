"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { journeyContext } from "../../lib/db/server";
import { course } from "../../lib/course";
import { russianLayer } from "../../lib/guided-ru";
import { assignedSteps, audioFormat, voiceLimit } from "../../lib/study";
import { parseDue } from "../../lib/homework-view";

export async function assign(journey: string, id: string, form: FormData) {
  const ctx = await journeyContext(journey);
  const lesson = String(form.get("lesson")),
    step = String(form.get("step")),
    prompt = String(form.get("prompt") || "").trim();
  if (
    !ctx?.teacher ||
    !(ctx?.reversed
      ? Boolean(russianLayer[lesson])
      : course.lessons.some((l) => l.id === lesson)) ||
    !assignedSteps.some((s) => s === step) ||
    !prompt ||
    prompt.length > 2000
  )
    throw Error("Invalid assignment");
  // An optional due date, in the teacher's own time zone.
  const zone = (await ctx.db.from("profiles").select("review_timezone").eq("id", ctx.user.id).maybeSingle()).data?.review_timezone || "UTC";
  const due = parseDue(String(form.get("due") || ""), new Date(), zone);
  const row: Record<string, unknown> = { id, journey_id: journey, lesson_id: lesson, activity_id: step, prompt };
  let { error } = await ctx.db.from("assignments").insert(due ? { ...row, due_on: due } : row);
  // A database without the teacher-view migration just ignores the due date.
  if (error?.code === "42703") ({ error } = await ctx.db.from("assignments").insert(row));
  if (error) {
    const existing = await ctx.db
      .from("assignments")
      .select("id")
      .match({
        id,
        journey_id: journey,
        lesson_id: lesson,
        activity_id: step,
        prompt,
      })
      .maybeSingle();
    if (error.code !== "23505" || !existing.data)
      throw Error("Could not assign");
  }
  revalidatePath("/workspace/" + journey + "/homework");
}
async function task(journey: string, id: string, teacher: boolean) {
  const ctx = await journeyContext(journey);
  if (!ctx || ctx.teacher !== teacher) throw Error("Wrong journey role");
  const { data, error } = await ctx.db
    .from("assignments")
    .select("id")
    .eq("journey_id", journey)
    .eq("id", id)
    .single();
  if (error || !data) throw Error("Assignment unavailable");
  return ctx;
}
export async function submitWork(journey: string, id: string, form: FormData) {
  const ctx = await task(journey, id, false);
  const body = String(form.get("answer") || "").trim(),
    file = form.get("voice");
  const audio = file instanceof File && file.size > 0 ? file : null;
  if (
    (!body && !audio) ||
    body.length > 4000 ||
    (audio && (form.get("consent") !== "yes" || audio.size > voiceLimit))
  )
    throw Error("Invalid submission");
  const folder = ctx.db.storage.from("lesson-voice");
  const bytes = audio ? new Uint8Array(await audio.arrayBuffer()) : null;
  const path = bytes
    ? [
        journey,
        ctx.user.id,
        id,
        createHash("sha256").update(bytes).digest("hex"),
      ].join("/")
    : null;
  const old = await ctx.db
    .from("submissions")
    .select("body,voice_path,withdrawn")
    .eq("assignment_id", id)
    .maybeSingle();
  if (old.error) throw Error("Could not read assignment");
  if (old.data?.withdrawn) throw Error("Finish withdrawal first");
  if (audio && path && bytes) {
    const type = audioFormat(bytes, audio.type);
    if (!type) throw Error("Unsupported recording");
    const uploaded = await folder.upload(path, bytes, {
      contentType: type,
      cacheControl: "0",
      upsert: false,
    });
    if (uploaded.error) {
      // A retried request can encounter its already-uploaded recording. Publish only the bytes it chose.
      const stored = await folder.download(path);
      if (
        !stored.data ||
        createHash("sha256")
          .update(new Uint8Array(await stored.data.arrayBuffer()))
          .digest("hex") !== createHash("sha256").update(bytes).digest("hex")
      )
        throw Error("Could not upload this recording");
    }
  }
  const { error } = await ctx.db
    .from("submissions")
    .insert({ assignment_id: id, body, voice_path: path });
  if (error) {
    const { data } = await ctx.db
      .from("submissions")
      .select("body,voice_path,withdrawn")
      .eq("assignment_id", id)
      .maybeSingle();
    if (
      !data ||
      data.withdrawn ||
      data.body !== body ||
      data.voice_path !== path
    )
      throw Error("Could not submit");
  }
  revalidatePath("/workspace/" + journey + "/homework");
}
export async function withdrawWork(
  journey: string,
  id: string,
  response: string
) {
  const ctx = await task(journey, id, false);
  const submission = ctx.db.from("submissions");
  const { data, error } = await submission
    .update({ withdrawn: true })
    .eq("assignment_id", id)
    .eq("response_id", response)
    .select("assignment_id");
  if (error) throw Error("Could not withdraw");
  if (!data?.length) {
    revalidatePath("/workspace/" + journey + "/homework");
    return;
  }
  // Revoke teacher visibility before deleting bytes. Repeating this operation finishes partial cleanup.
  await clearVoiceFolder(ctx, id);
  const result = await submission
    .delete()
    .eq("assignment_id", id)
    .eq("response_id", response);
  if (result.error) throw Error("Could not delete submission");
  revalidatePath("/workspace/" + journey + "/homework");
}
export async function giveFeedback(
  journey: string,
  id: string,
  response: string,
  body: string
) {
  const ctx = await task(journey, id, true);
  const value = body.trim();
  if (!value || value.length > 4000) throw Error("Invalid feedback");
  const { error } = await ctx.db.rpc("review_submission", {
    task_id: id,
    response,
    comment_body: value,
  });
  if (error) throw Error("Could not save feedback for this response");
  revalidatePath("/workspace/" + journey + "/homework");
}

export async function discardPendingVoice(journey: string, id: string) {
  const ctx = await task(journey, id, false);
  await clearVoiceFolder(ctx, id);
  revalidatePath("/workspace/" + journey + "/homework");
}

async function clearVoiceFolder(
  ctx: NonNullable<Awaited<ReturnType<typeof journeyContext>>>,
  id: string
) {
  const bucket = ctx.db.storage.from("lesson-voice");
  const prefix = [ctx.journey.id, ctx.user.id, id].join("/");
  const listed = await bucket.list(prefix, { limit: 100 });
  if (listed.error) throw Error("Recording lookup failed");
  if (listed.data.length) {
    const result = await bucket.remove(
      listed.data.map((f) => prefix + "/" + f.name)
    );
    if (result.error || result.data.length !== listed.data.length)
      throw Error("Recording deletion failed");
    if (listed.data.length === 100) await clearVoiceFolder(ctx, id);
  }
}
