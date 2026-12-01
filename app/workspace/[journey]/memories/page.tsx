import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import type { Mode } from "../../../../lib/demo";
import { Memories, type MemoryItem } from "../../memories";
export default async function Page({
  params,
}: {
  params: Promise<{ journey: string }>;
}) {
  const { journey } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const [profile, items] = await Promise.all([
    ctx.db.from("profiles").select("mode").eq("id", ctx.user.id).single(),
    ctx.db
      .from("memories")
      .select("id,owner_id,title,body,shared,media_kind")
      .eq("journey_id", journey)
      .order("updated_at", { ascending: false }),
  ]);
  if (profile.error || items.error) throw Error("Could not open memories");
  return (
    <Memories
      journey={journey}
      userId={ctx.user.id}
      items={(items.data || []) as MemoryItem[]}
      mode={profile.data.mode as Mode}
    />
  );
}
