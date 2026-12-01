import { journeyContext } from "../../../../../lib/db/server";
import { backup } from "../../../../../lib/backup";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ journey: string }> }
) {
  const { journey } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx || ctx.teacher) return new Response(null, { status: 404 });
  const { data, error } = await ctx.db
    .from("lesson_progress")
    .select("unit_id,activity_id,completed_at")
    .eq("journey_id", journey)
    .order("unit_id");
  if (error) throw Error("Could not export progress");
  const file = backup.parse({
    format: "lingora.progress.v1",
    owner: ctx.user.id,
    journey,
    progress: data,
  });
  return Response.json(file, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="lingora-progress.json"',
    },
  });
}
