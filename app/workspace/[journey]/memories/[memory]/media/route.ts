import { journeyContext } from "../../../../../../lib/db/server";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ journey: string; memory: string }> }
) {
  const { journey, memory } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx) return new Response(null, { status: 404 });
  const { data } = await ctx.db
    .from("memories")
    .select("media_path")
    .eq("journey_id", journey)
    .eq("id", memory)
    .maybeSingle();
  if (!data?.media_path) return new Response(null, { status: 404 });
  const signed = await ctx.db.storage
    .from("together-media")
    .createSignedUrl(data.media_path, 60);
  if (!signed.data) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 307,
    headers: {
      Location: signed.data.signedUrl,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
