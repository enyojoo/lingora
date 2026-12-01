import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { dailyCard } from "../../../../lib/discover";
import { translator, type Mode } from "../../../../lib/demo";
import { TogetherHub } from "../../together-hub";
export default async function Page({
  params,
}: {
  params: Promise<{ journey: string }>;
}) {
  const { journey } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const [profile, saved, sessions] = await Promise.all([
    ctx.db.from("profiles").select("mode").eq("id", ctx.user.id).single(),
    ctx.db.from("saved_prompts").select("card_id").eq("journey_id", journey),
    ctx.db
      .from("together_sessions")
      .select("id,activity,position,card_ids")
      .eq("journey_id", journey)
      .neq("phase", "done")
      .order("updated_at", { ascending: false })
      .limit(8),
  ]);
  if (profile.error || saved.error || sessions.error)
    throw Error("Could not open Together");
  const mode = profile.data.mode as Mode;
  const t = translator(mode);
  return (
    <main className="reader">
      <Link href="/workspace">← {t("Course map", "Карта курса")}</Link>
      <p className="kicker">{t("Together", "Вместе")}</p>
      <h1>{t("Discover each other", "Узнаём друг друга")}</h1>
      <TogetherHub
        journey={journey}
        mode={mode}
        daily={dailyCard()}
        saved={(saved.data || []).map((row) => row.card_id)}
        sessions={(sessions.data || []).map((row) => ({
          id: row.id,
          activity: row.activity,
          position: row.position,
          cardIds: row.card_ids,
        }))}
      />
    </main>
  );
}
