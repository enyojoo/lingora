import { journeyContext } from "../../../../../../../lib/db/server";

/** One photo or recording of a memory. The database decides who may see it: your own, or your partner's once shared. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ journey: string; memory: string; file: string }> }
) {
  const { journey, memory, file } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx) return new Response(null, { status: 404 });
  const { data } = await ctx.db
    .from("memory_media")
    .select("path")
    .eq("journey_id", journey)
    .eq("memory_id", memory)
    .eq("id", file)
    .maybeSingle();
  if (!data?.path) return new Response(null, { status: 404 });
  const signed = await ctx.db.storage.from("together-media").createSignedUrl(data.path, 300);
  if (!signed.data) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 307,
    headers: {
      Location: signed.data.signedUrl,
      // Kept for a few minutes so scrolling back does not fetch again; short, so unsharing takes effect soon.
      "Cache-Control": "private, max-age=240",
      "Referrer-Policy": "no-referrer",
    },
  });
}
