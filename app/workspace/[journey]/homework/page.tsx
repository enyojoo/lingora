import { toMode } from "../../../../lib/demo";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { course } from "../../../../lib/course";
import { russianLayer, russianUnitIds } from "../../../../lib/guided-ru";
import { Homework, type HomeworkItem } from "../../homework";
import { dayIn } from "../../../../lib/today";
import { titled } from "../../../../lib/locale-server";
export default async function Page({
  params,
}: {
  params: Promise<{ journey: string }>;
}) {
  const { journey } = await params,
    ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const select = (withDue: boolean) =>
    ctx.db
      .from("assignments")
      .select(
        (withDue ? "id,lesson_id,activity_id,prompt,due_on," : "id,lesson_id,activity_id,prompt,") +
          "submissions(response_id,body,voice_path,withdrawn,teacher_feedback(body))"
      )
      .eq("journey_id", journey)
      .order("created_at", { ascending: false });
  const readItems = async () => {
    const first = await select(true);
    // Until the teacher-view migration is applied there is simply no due date.
    return first.error?.code === "42703" ? select(false) : first;
  };
  const [profile, items, pending] = await Promise.all([
    ctx.db.from("profiles").select("mode,review_timezone").eq("id", ctx.user.id).single(),
    readItems(),
    ctx.db.rpc("pending_voice_uploads", { journey }),
  ]);
  if (profile.error || items.error || pending.error)
    throw Error("Could not load assignments");
  return (
    <Homework
      journey={journey}
      teacher={ctx.teacher}
      today={dayIn(profile.data.review_timezone || "UTC")}
      mode={toMode(profile.data.mode)}
      items={(items.data as unknown as HomeworkItem[]).map((item) => ({
        ...item,
        pendingVoice: (pending.data as { assignment_id: string }[]).some(
          (p) => p.assignment_id === item.id
        ),
      }))}
      lessons={
        ctx.reversed
          ? russianUnitIds.map((id) => ({ id, en: russianLayer[id].title[0], ru: russianLayer[id].title[1] }))
          : course.lessons.map((l) => ({ id: l.id, en: l.title, ru: l.ru }))
      }
    />
  );
}

export const generateMetadata = () => titled("Homework", "Задания");
