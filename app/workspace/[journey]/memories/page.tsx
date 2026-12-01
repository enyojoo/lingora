import { toMode } from "../../../../lib/demo";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { getWorkspace, signedPhotos } from "../../../../lib/workspace";
import { dayIn } from "../../../../lib/today";
import { sortEntries, type MemoryEntry, type MemoryFile } from "../../../../lib/memories";
import { Memories } from "../../memories";

import { titled } from "../../../../lib/locale-server";
type Row = {
  id: string;
  owner_id: string;
  title: string;
  body: string;
  shared: boolean;
  happened_on?: string;
  created_at: string;
  media_kind?: "image" | "audio" | null;
  memory_media?: { id: string; kind: "image" | "audio"; position: number; width: number | null; height: number | null }[];
};

export default async function Page({ params, searchParams }: { params: Promise<{ journey: string }>; searchParams: Promise<{ new?: string }> }) {
  const { journey } = await params;
  const { new: compose } = await searchParams;
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const read = async () => {
    const full = await ctx.db
      .from("memories")
      .select("id,owner_id,title,body,shared,happened_on,created_at,memory_media(id,kind,position,width,height)")
      .eq("space_id", ctx.journey.space_id)
      .order("happened_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (!full.error) return full;
    // Before the timeline migration: the old single photo or recording, dated by when it was saved.
    return ctx.db
      .from("memories")
      .select("id,owner_id,title,body,shared,created_at,media_kind")
      .eq("space_id", ctx.journey.space_id)
      .order("created_at", { ascending: false });
  };
  const [profile, items, workspace] = await Promise.all([
    ctx.db.from("profiles").select("mode,display_name,preferred_address,review_timezone").eq("id", ctx.user.id).single(),
    read(),
    getWorkspace(),
  ]);
  if (profile.error || items.error) throw Error("Could not open memories");
  const mode = toMode(profile.data.mode);
  const entries: MemoryEntry[] = ((items.data ?? []) as unknown as Row[]).map((row) => {
    const files: MemoryFile[] = row.memory_media
      ? row.memory_media.map((f) => ({ id: f.id, kind: f.kind, position: f.position, width: f.width, height: f.height }))
      : row.media_kind
        ? [{ id: "legacy", kind: row.media_kind, position: 0, width: null, height: null }]
        : [];
    return {
      id: row.id,
      owner_id: row.owner_id,
      title: row.title,
      body: row.body,
      shared: row.shared,
      happened_on: row.happened_on ?? row.created_at.slice(0, 10),
      created_at: row.created_at,
      files,
    };
  });
  const me = (profile.data.preferred_address || profile.data.display_name || "").trim() || (mode === "ru" ? "Вы" : "You");
  // Profile photos for the author chips. Quiet if the photo migration has not been applied.
  const mine = await ctx.db.from("profiles").select("avatar_path").eq("id", ctx.user.id).maybeSingle();
  const theirPath = workspace.state?.partner?.avatar ?? null;
  const urls = await signedPhotos(ctx.db, [mine.data?.avatar_path, theirPath]);
  const photos = {
    me: mine.data?.avatar_path ? (urls.get(mine.data.avatar_path) ?? null) : null,
    partner: theirPath ? (urls.get(theirPath) ?? null) : null,
  };
  const partner = workspace.state?.partner?.name || (mode === "ru" ? "Партнёр" : "Your partner");
  return (
    <Memories
      // A fresh start each time the quick-share link is used, even from this same page.
      key={compose ? "new" : "list"}
      startOpen={Boolean(compose)}
      journey={journey}
      userId={ctx.user.id}
      items={sortEntries(entries)}
      mode={mode}
      today={dayIn(profile.data.review_timezone || "UTC")}
      names={{ me, partner }}
      photos={photos}
    />
  );
}

export const generateMetadata = () => titled("Memories", "Воспоминания");
