import { journeyContext } from "../../../../../../lib/db/server";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ journey: string; assignment: string }> }
) {
  const { journey, assignment } = await params,
    ctx = await journeyContext(journey);
  if (!ctx) return new Response(null, { status: 404 });
  const { data } = await ctx.db
    .from("assignments")
    .select("submissions(voice_path,withdrawn)")
    .eq("journey_id", journey)
    .eq("id", assignment)
    .maybeSingle();
  const rows = data?.submissions,
    submitted = Array.isArray(rows) ? rows[0] : rows;
  if (!submitted?.voice_path || submitted.withdrawn)
    return new Response(null, { status: 404 });
  const signed = await ctx.db.storage
    .from("lesson-voice")
    .createSignedUrl(submitted.voice_path, 60);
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
