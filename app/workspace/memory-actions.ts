"use server";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { journeyContext } from "../../lib/db/server";
import { imageFormat, imageLimit } from "../../lib/discover";
import { audioFormat, voiceLimit } from "../../lib/study";
import { chosenDay, MAX_PHOTOS, MAX_VIDEOS, VIDEO_LIMIT, VIDEO_TYPES } from "../../lib/memories";
import { dayIn } from "../../lib/today";

/** Postgres "no such column" / "no such table": the timeline migration (024) has not been applied yet. */
const needsUpdate = (e: { code?: string } | null) => e?.code === "42703" || e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST200";

/** Why adding a file was turned down. The form shows each one in plain words (server error text is hidden in production). */
export type Refusal = "limit" | "unsupported" | "too_large" | "update" | "unavailable" | "failed";
class Refused extends Error {
  constructor(readonly code: Refusal) {
    super(code);
  }
}
async function guarded<T>(work: () => Promise<T>): Promise<T | { error: Refusal }> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof Refused) return { error: e.code };
    throw e;
  }
}

async function room(journey: string) {
  const ctx = await journeyContext(journey);
  if (!ctx) throw Error("Journey unavailable");
  return ctx;
}
async function today(ctx: Awaited<ReturnType<typeof room>>) {
  const zone = (await ctx.db.from("profiles").select("review_timezone").eq("id", ctx.user.id).maybeSingle()).data?.review_timezone || "UTC";
  return dayIn(zone);
}
function words(form: FormData) {
  const title = String(form.get("title") || "").trim();
  const body = String(form.get("body") || "").trim();
  if (!title || title.length > 160 || body.length > 4000) throw Error("Invalid memory");
  return { title, body };
}
/**
 * A memory belongs to the pair, not to a role. It is saved under whichever journey (teaching direction) was open
 * when it was made, and shown under both, so every page that lists memories is refreshed for both.
 */
const refresh = (journey: string, home: string = journey) => {
  for (const j of new Set([journey, home])) {
    revalidatePath("/workspace/" + j + "/memories");
    revalidatePath("/workspace/" + j + "/together");
  }
};

/** Creates the memory itself (title, note, the day it happened, whether it is shared). Files are added next, one by one. */
export async function createMemory(journey: string, form: FormData): Promise<{ id: string }> {
  const { title, body } = words(form);
  const ctx = await room(journey);
  const day = chosenDay(String(form.get("day") || ""), await today(ctx));
  let created = await ctx.db.from("memories").insert({ journey_id: journey, title, body, happened_on: day }).select("id").single();
  // Before the timeline migration there is no date column: the memory is still kept.
  if (needsUpdate(created.error)) created = await ctx.db.from("memories").insert({ journey_id: journey, title, body }).select("id").single();
  if (created.error || !created.data) throw Error("Could not save the memory");
  const id = created.data.id as string;
  if (form.get("share") === "yes") {
    const shared = await ctx.db.from("memories").update({ shared: true }).eq("id", id).select("id");
    if (shared.error || !shared.data?.length) throw Error("Saved privately. Sharing did not finish.");
  }
  refresh(journey);
  return { id };
}

/** Changes the title, note and day of one of your memories. */
export async function updateMemoryDetails(journey: string, id: string, form: FormData) {
  const { title, body } = words(form);
  const ctx = await room(journey);
  const day = chosenDay(String(form.get("day") || ""), await today(ctx));
  let result = await ctx.db.from("memories").update({ title, body, happened_on: day }).eq("id", id).select("id");
  if (needsUpdate(result.error)) result = await ctx.db.from("memories").update({ title, body }).eq("id", id).select("id");
  if (result.error || !result.data?.length) throw Error("Could not update the memory");
  refresh(journey);
}

/**
 * Checks the memory is the signed-in person's and returns the journey it was saved under. Its files live under
 * that journey, which may not be the one open now (roles can swap), so paths are built from it.
 */
async function ownMemory(ctx: Awaited<ReturnType<typeof room>>, memory: string): Promise<string> {
  const { data, error } = await ctx.db.from("memories").select("id,owner_id,journey_id").eq("id", memory).maybeSingle();
  if (error || !data || data.owner_id !== ctx.user.id) throw new Refused("unavailable");
  return data.journey_id as string;
}

/** Adds the database row for a file that is already in storage. */
async function register(
  ctx: Awaited<ReturnType<typeof room>>,
  journey: string,
  memory: string,
  kind: "image" | "audio" | "video",
  path: string,
  size?: { width: number; height: number }
) {
  const taken = await ctx.db.from("memory_media").select("position").eq("memory_id", memory).order("position", { ascending: false }).limit(1);
  if (needsUpdate(taken.error)) throw new Refused("update");
  const position = kind === "audio" ? 0 : (taken.data?.[0]?.position ?? -1) + 1;
  const row = await ctx.db
    .from("memory_media")
    .insert({ memory_id: memory, journey_id: journey, owner_id: ctx.user.id, kind, path, position: Math.min(position, 11), width: size?.width ?? null, height: size?.height ?? null })
    .select("id")
    .single();
  if (row.error?.code === "23505") {
    const existing = await ctx.db.from("memory_media").select("id").eq("memory_id", memory).eq("path", path).single();
    if (existing.data) return existing.data.id as string;
  }
  if (row.error?.code === "23514") throw new Refused("limit");
  if (needsUpdate(row.error)) throw new Refused("update");
  if (row.error || !row.data) throw new Refused("failed");
  return row.data.id as string;
}

async function attach(
  ctx: Awaited<ReturnType<typeof room>>,
  journey: string,
  memory: string,
  kind: "image" | "audio",
  bytes: Uint8Array,
  mime: string,
  size?: { width: number; height: number }
) {
  const path = [journey, ctx.user.id, memory, createHash("sha256").update(bytes).digest("hex")].join("/");
  const uploaded = await ctx.db.storage.from("together-media").upload(path, bytes, { contentType: mime, cacheControl: "0", upsert: false });
  // The very same file added twice is already there: that is fine.
  if (uploaded.error && !/exist|duplicate/i.test(uploaded.error.message)) throw new Refused("failed");
  return register(ctx, journey, memory, kind, path, size);
}

const dimension = (v: FormDataEntryValue | null) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 10000 ? n : null;
};

/** Adds one photo (the phone has already shrunk it). Checked as a real image and counted against the limit. */
async function addPhoto(journey: string, memory: string, form: FormData): Promise<{ id: string }> {
  const ctx = await room(journey);
  const home = await ownMemory(ctx, memory);
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) throw new Refused("unsupported");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageFormat(bytes, file.type);
  if (!type) throw new Refused(bytes.length > imageLimit ? "too_large" : "unsupported");
  const count = await ctx.db.from("memory_media").select("id", { count: "exact", head: true }).eq("memory_id", memory).in("kind", ["image", "video"]);
  if (needsUpdate(count.error)) throw new Refused("update");
  if ((count.count ?? 0) >= MAX_PHOTOS) throw new Refused("limit");
  const width = dimension(form.get("width")), height = dimension(form.get("height"));
  const id = await attach(ctx, home, memory, "image", bytes, type, width && height ? { width, height } : undefined);
  refresh(journey, home);
  return { id };
}

/** Adds (or replaces) the voice note. Needs the person's explicit choice to keep a recording. */
async function addVoice(journey: string, memory: string, form: FormData): Promise<{ id: string }> {
  const ctx = await room(journey);
  const home = await ownMemory(ctx, memory);
  if (form.get("consent") !== "yes") throw new Refused("unsupported");
  const file = form.get("voice");
  if (!(file instanceof File) || file.size === 0) throw new Refused("unsupported");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = audioFormat(bytes, file.type);
  if (!type || bytes.length > voiceLimit) throw new Refused("unsupported");
  // One recording per memory: a new one replaces the old.
  const old = await ctx.db.from("memory_media").select("id,path").eq("memory_id", memory).eq("kind", "audio");
  if (needsUpdate(old.error)) throw new Refused("update");
  for (const o of old.data ?? []) await removeFile(ctx, memory, o.id as string, o.path as string);
  const id = await attach(ctx, home, memory, "audio", bytes, type);
  refresh(journey, home);
  return { id };
}

async function removeFile(ctx: Awaited<ReturnType<typeof room>>, memory: string, file: string, path: string) {
  const removed = await ctx.db.storage.from("together-media").remove([path]);
  if (removed.error) throw Error("Could not delete the file");
  const { error } = await ctx.db.from("memory_media").delete().eq("id", file).eq("memory_id", memory);
  if (error) throw Error("Could not delete the file");
}

/** Removes one photo or the voice note from your memory. */
export async function removeMemoryFile(journey: string, memory: string, file: string) {
  const ctx = await room(journey);
  const home = await ownMemory(ctx, memory);
  const { data, error } = await ctx.db.from("memory_media").select("path").eq("id", file).eq("memory_id", memory).maybeSingle();
  if (error || !data) throw Error("File unavailable");
  await removeFile(ctx, memory, file, data.path as string);
  refresh(journey, home);
}

const pathPattern = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[a-f0-9]{64}$/;

/**
 * Step one of adding a video: checks the person owns the memory and has room, then gives a one-time ticket to
 * upload straight to storage. Videos are too big to pass through the app, so the phone sends them directly.
 */
async function prepareVideo(journey: string, memory: string, mime: string, size: number): Promise<{ path: string; token: string }> {
  const ctx = await room(journey);
  const home = await ownMemory(ctx, memory);
  if (!(VIDEO_TYPES as readonly string[]).includes(mime)) throw new Refused("unsupported");
  if (!Number.isFinite(size) || size < 1 || size > VIDEO_LIMIT) throw new Refused("too_large");
  const counts = await ctx.db.from("memory_media").select("kind").eq("memory_id", memory);
  if (needsUpdate(counts.error)) throw new Refused("update");
  const kinds = (counts.data ?? []).map((r) => r.kind as string);
  if (kinds.filter((k) => k !== "audio").length >= MAX_PHOTOS) throw new Refused("limit");
  if (kinds.filter((k) => k === "video").length >= MAX_VIDEOS) throw new Refused("limit");
  const path = [home, ctx.user.id, memory, randomBytes(32).toString("hex")].join("/");
  const ticket = await ctx.db.storage.from("together-media").createSignedUploadUrl(path);
  if (ticket.error || !ticket.data) throw new Refused("failed");
  return { path, token: ticket.data.token };
}

/** Step two: the clip is in storage. It is checked (really a video, within the size limit) before it is attached. */
async function addVideo(journey: string, memory: string, path: string, width: number, height: number): Promise<{ id: string }> {
  const ctx = await room(journey);
  const home = await ownMemory(ctx, memory);
  const prefix = [home, ctx.user.id, memory].join("/");
  if (!pathPattern.test(path) || !path.startsWith(prefix + "/")) throw new Refused("failed");
  const bucket = ctx.db.storage.from("together-media");
  const name = path.slice(prefix.length + 1);
  const found = await bucket.list(prefix, { search: name, limit: 1 });
  const info = found.data?.find((f) => f.name === name);
  const meta = (info?.metadata ?? {}) as { size?: number; mimetype?: string };
  if (!info) throw new Refused("failed");
  const ok = typeof meta.size === "number" && meta.size > 0 && meta.size <= VIDEO_LIMIT && (VIDEO_TYPES as readonly string[]).includes(String(meta.mimetype));
  if (!ok) {
    // Not a video, or too big: it does not stay in storage.
    await bucket.remove([path]);
    throw new Refused("unsupported");
  }
  const dims = Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width <= 10000 && height <= 10000 ? { width, height } : undefined;
  const id = await register(ctx, home, memory, "video", path, dims);
  refresh(journey, home);
  return { id };
}

export async function addMemoryPhoto(journey: string, memory: string, form: FormData) {
  return guarded(() => addPhoto(journey, memory, form));
}
export async function addMemoryVoice(journey: string, memory: string, form: FormData) {
  return guarded(() => addVoice(journey, memory, form));
}
export async function prepareMemoryVideo(journey: string, memory: string, mime: string, size: number) {
  return guarded(() => prepareVideo(journey, memory, mime, size));
}
export async function addMemoryVideo(journey: string, memory: string, path: string, width: number, height: number) {
  return guarded(() => addVideo(journey, memory, path, width, height));
}
