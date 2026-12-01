import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { dailyCard } from "../../../../lib/discover";
import { translator, toMode } from "../../../../lib/demo";
import { TogetherHub } from "../../together-hub";
import { course } from "../../../../lib/course";
import { russianLayer, russianUnitIds } from "../../../../lib/guided-ru";
import { currentLessonId } from "../../../../lib/course-sequence";
import { titled } from "../../../../lib/locale-server";
export default async function Page({
  params,
}: {
  params: Promise<{ journey: string }>;
}) {
  const { journey } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const [profile, saved, sessions, progress] = await Promise.all([
    ctx.db.from("profiles").select("mode").eq("id", ctx.user.id).single(),
    ctx.db.from("saved_prompts").select("card_id").eq("journey_id", journey),
    ctx.db
      .from("together_sessions")
      .select("id,activity,position,card_ids")
      .eq("journey_id", journey)
      .neq("phase", "done")
      .order("updated_at", { ascending: false })
      .limit(8),
    ctx.db.from("lesson_progress").select("unit_id,completed_at").eq("journey_id", journey),
  ]);
  if (profile.error || saved.error || sessions.error)
    throw Error("Could not open Together");
  const mode = toMode(profile.data.mode);
  const t = translator(mode);
  // Conversation cards can follow the lesson being studied: offer it, and let the pair choose another.
  const lessons = ctx.reversed
    ? russianUnitIds.map((id) => ({ id, en: russianLayer[id].title[0], ru: russianLayer[id].title[1] }))
    : course.lessons.map((l) => ({ id: l.id, en: l.title, ru: l.ru }));
  const lesson = currentLessonId(progress.data ?? [], ctx.reversed);
  return (
    <main className="reader">
      <Link className="back" href="/workspace">← {t("Course map", "Карта курса")}</Link>
      
      <h1>{t("Discover each other", "Узнаём друг друга")}</h1>
      <TogetherHub
        journey={journey}
        mode={mode}
        lessons={lessons}
        lesson={lesson}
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

export const generateMetadata = () => titled("Together", "Вместе");
