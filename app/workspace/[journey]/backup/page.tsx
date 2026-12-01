import { toMode } from "../../../../lib/demo";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { BackupForm } from "./form";
import { titled } from "../../../../lib/locale-server";
export default async function Page({
  params,
}: {
  params: Promise<{ journey: string }>;
}) {
  const { journey } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx || ctx.teacher) notFound();
  const [profile, rows] = await Promise.all([
    ctx.db.from("profiles").select("mode").eq("id", ctx.user.id).single(),
    ctx.db.from("lesson_progress").select("unit_id").eq("journey_id", journey),
  ]);
  if (profile.error || rows.error) throw Error("Could not load progress");
  return (
    <BackupForm
      journey={journey}
      owner={ctx.user.id}
      existing={rows.data.map((r) => r.unit_id)}
      mode={toMode(profile.data.mode)}
    />
  );
}

export const generateMetadata = () => titled("Backup", "Копия прогресса");
