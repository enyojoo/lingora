import { notFound } from "next/navigation";
import Link from "next/link";
import { course, unitContent } from "../../../../lib/course";
import { journeyContext } from "../../../../lib/db/server";
import { translator, type Mode } from "../../../../lib/demo";
import { lessonSteps, reviewSteps } from "../../../../lib/activities";
import { Player } from "../../player";
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<{ activity?: string }>;
  params: Promise<{ journey: string; unit: string }>;
}) {
  const { journey, unit } = await params;
  const ctx = await journeyContext(journey);
  const content = unitContent(unit);
  if (!content || !ctx) notFound();
  const { db, user, teacher } = ctx;
  const [profile, saved, note] = await Promise.all([
    db.from("profiles").select("mode").eq("id", user.id).single(),
    db
      .from("lesson_progress")
      .select("activity_id,revision,completed_at")
      .eq("journey_id", journey)
      .eq("unit_id", unit)
      .maybeSingle(),
    db
      .from("private_notes")
      .select("body")
      .eq("journey_id", journey)
      .eq("unit_id", unit)
      .eq("owner_id", user.id)
      .maybeSingle(),
  ]);
  if (profile.error || saved.error || note.error)
    throw Error("Could not open lesson");
  const mode = profile.data.mode as Mode,
    t = translator(mode);
  const requested = (await searchParams).activity;
  const entry =
    requested &&
    content.kind === "lesson" &&
    lessonSteps.some((s) => s === requested)
      ? requested
      : null;
  const guide = teacher ? course.lessons.find((l) => l.id === unit) : null;
  return (
    <main className="reader">
      <Link href="/workspace">← {t("Course map", "Карта курса")}</Link>
      <p className="kicker">
        {teacher
          ? t(
              "Teacher · read-only lesson preview",
              "Преподаватель · просмотр урока"
            )
          : t("Learning journey", "Учебный курс")}
      </p>
      <h1>{t(...content.title)}</h1>
      <p>{t(content.goal[0], content.goal[1])}</p>
      {content.kind==="lesson"&&<Link href={"/workspace/"+journey+"/"+unit+"/guided"}>{t("Guided lesson","Пошаговый урок")} →</Link>}
      {guide && (
        <details className="panel">
          <summary>
            {t("Teaching guide and answers", "Руководство и ответы")}
          </summary>
          <p>{guide.teacher}</p>
          <p>{guide.pron}</p>
          {guide.grammarRu && <p lang="ru">{guide.grammarRu}</p>}
          <ul>
            {guide.exercise.map(([question, answer]) => (
              <li key={question}>
                {question} — {answer}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Player
        key={journey + unit + user.id + (entry || "")}
        owner={user.id}
        journey={journey}
        unit={unit}
        content={content}
        teacher={teacher}
        mode={mode}
        initial={
          (saved.data && {
            ...saved.data,
            activity_id: entry || saved.data.activity_id,
          }) || {
            activity_id:
              entry ||
              (content.kind === "review" ? reviewSteps[0] : lessonSteps[0]),
            revision: 0,
            completed_at: null,
          }
        }
        initialNote={note.data?.body || ""}
      />
    </main>
  );
}
