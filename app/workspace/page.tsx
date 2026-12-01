import {courseSequence,guidedPath} from "../../lib/course-sequence";
import Link from "next/link";
import { account } from "../../lib/db/server";
import { course } from "../../lib/course";
import { dailyCard } from "../../lib/discover";
import { translator, type Mode } from "../../lib/demo";
import { QuickPractice } from "./quick-practice";
import { preferences } from "./actions";
export default async function Dashboard() {
  const { db, user } = await account();
  const [profile, journeys, progress, invites] = await Promise.all([
    db
      .from("profiles")
      .select("display_name,mode,theme,preferred_address,interests,favourite_food,learning_goal,study_schedule,preferred_minutes")
      .eq("id", user.id)
      .maybeSingle(),
    db.from("learning_journeys").select("id,teacher_id,learner_id"),
    db
      .from("lesson_progress")
      .select("journey_id,unit_id,activity_id,completed_at,updated_at")
      .order("updated_at", { ascending: false }),
    db.from("guided_lessons").select("journey_id,unit_id,social").in("social",["invite","offer","joined"]),
  ]);
  if (profile.error || journeys.error || progress.error || invites.error)
    throw Error("Could not load workspace");
  const p = profile.data,
    t = translator((p?.mode || "ru") as Mode),
    daily = dailyCard();
  return (
    <main>
      <p className="kicker">
        Lingora · {t("Private space", "Личное пространство")}
      </p>
      <h1>{t("My course", "Мой курс")}</h1>
      {(p?.preferred_address||p?.display_name) && <p>{p.preferred_address||p.display_name}</p>}
      {!journeys.data?.length && (
        <p>
          {t(
            "Your journey opens once both invitations have been accepted.",
            "Курс откроется, когда оба участника примут приглашения."
          )}
        </p>
      )}
      {journeys.data?.map((j) => {
        const teacher = j.teacher_id === user.id;
        const rows = progress.data.filter((x) => x.journey_id === j.id),
          done = new Set(
            rows.filter((x) => x.completed_at).map((x) => x.unit_id)
          );
        const resume =
          rows.find((x) => !x.completed_at)?.unit_id ||
          courseSequence.find(id=>!done.has(id));
        const resumeLesson =
          resume?.startsWith("ru-en-")
            ? course.lessons.find((l) => l.id === resume)
            : null;
        const pendingInvite = invites.data.filter(
          (i) =>
            i.journey_id === j.id &&
            i.social === (teacher ? "invite" : "offer")
        );
        const shared = invites.data.filter(
          (i) => i.journey_id === j.id && i.social === "joined"
        );
        const base = "/workspace/" + j.id + "/";
        return (
          <section id={"learn-" + j.id} className="panel" key={j.id}>
            <small>
              {teacher
                ? t("Teaching workspace", "Для преподавателя")
                : t("Learning journey", "Учебный курс")}{" "}
              · RU → EN
            </small>
            <h2>{t("English conversation", "Разговорный английский")}</h2>
            {!teacher && resumeLesson && (
              <div className="hero panel">
                <p className="kicker">{t("Next guided lesson", "Следующий урок")}</p>
                <h3>
                  {resumeLesson.legacyIndex + 1} · {t(resumeLesson.title, resumeLesson.ru)}
                </h3>
                <p>{t(resumeLesson.goal, resumeLesson.goalRu)}</p>
                <p>
                  {t("Default session", "Обычная длительность")} ·{" "}
                  {p?.preferred_minutes || 45} {t("min", "мин")} (
                  {t("30 or 45 at lesson start", "30 или 45 при старте урока")})
                </p>
                <Link className="primary" href={guidedPath(j.id, resumeLesson.id)}>
                  {done.has(resumeLesson.id)
                    ? t("Study again", "Пройти ещё раз")
                    : t("Begin lesson", "Начать урок")}{" "}
                  →
                </Link>
              </div>
            )}
            {teacher && (
              <div className="hero panel">
                <p className="kicker">{t("Teacher home", "Для преподавателя")}</p>
                {pendingInvite.map((i) => (
                  <p key={i.unit_id}>
                    <Link className="primary" href={guidedPath(j.id, i.unit_id)}>
                      {t("Join learner’s lesson", "Присоединиться к уроку")} · {i.unit_id}
                    </Link>
                  </p>
                ))}
                {!pendingInvite.length && !shared.length && (
                  <p>
                    {t(
                      "No pending invitation. Prepare materials for the next lesson.",
                      "Нет ожидающего приглашения. Подготовь материалы к следующему уроку."
                    )}
                  </p>
                )}
                {resumeLesson && (
                  <Link href={guidedPath(j.id, resumeLesson.id)}>
                    {t("Prepare next lesson", "Подготовить следующий урок")} ·{" "}
                    {t(resumeLesson.title, resumeLesson.ru)} →
                  </Link>
                )}
                <Link href={base + "homework"}>
                  {t("Review assignments and submissions", "Задания и ответы ученицы")} →
                </Link>
              </div>
            )}
            <p>
              {[...done].filter((id) => id.startsWith("ru-en-")).length} / 72{" "}
              {t("lessons completed", "уроков пройдено")}
            </p>
            {shared.map((i) => (
              <p key={i.unit_id}>
                <Link className="primary" href={guidedPath(j.id, i.unit_id)}>
                  {t("Open shared lesson", "Открыть совместный урок")} · {i.unit_id}
                </Link>
              </p>
            ))}
            {!teacher && resume ? (
              <Link href={guidedPath(j.id, resume)}>
                {t("Continue from last checkpoint", "Продолжить с сохранённого места")} →
              </Link>
            ) : teacher && !resume ? (
              <p>{t("You have completed all six months.", "Все шесть месяцев пройдены.")}</p>
            ) : null}
            <div className="row">
              <Link href={base + "together"}>{t("Together", "Вместе")} →</Link>
              <Link href={base + "memories"}>
                {t("Memories", "Воспоминания")} →
              </Link>
              <Link href={base + "notes"}>
                {t("My private notes", "Мои личные заметки")} →
              </Link>
              <Link href={base + "homework"}>
                {t("Assignments and feedback", "Задания и комментарии")} →
              </Link>
              {!teacher && (
                <Link href={base + "backup"}>
                  {t("Progress backup", "Копия прогресса")} →
                </Link>
              )}
              {!teacher && (
                <Link href={base + "vocabulary"}>
                  {t("My vocabulary", "Мой словарь")} →
                </Link>
              )}
            </div>
            {course.months.map(([en, ru], i) => (
              <details key={en}>
                <summary>
                  {i + 1} · {t(en, ru)}
                </summary>
                {course.lessons
                  .filter((l) => l.month === i + 1)
                  .map((l) => (
                    <Link className="lessonlink" href={guidedPath(j.id,l.id)} key={l.id}>
                      <small>{l.legacyIndex + 1}</small>
                      {t(l.title, l.ru)} {done.has(l.id) ? "✓" : ""}
                    </Link>
                  ))}
                <Link className="lessonlink" href={base + "review-0" + (i + 1)}>
                  {t("Monthly review", "Итоги месяца")}{" "}
                  {done.has("review-0" + (i + 1)) ? "✓" : ""}
                </Link>
              </details>
            ))}
          </section>
        );
      })}
      {journeys.data.length > 0 && (
        <QuickPractice
          mode={p?.mode || "ru"}
          journey={journeys.data[0].id}
          daily={{ en: daily.en, ru: daily.ru }}
          lessons={course.lessons.map((l) => ({
            id: l.id,
            en: l.title,
            ru: l.ru,
          }))}
        />
      )}
      {p && (
        <details className="panel" id="profile">
          <summary>
            {t("Profile and appearance", "Профиль и оформление")}
          </summary>
          <form className="settings" action={preferences}>
            <label>
              {t("Display name (optional)", "Имя (по желанию)")}
              <input
                name="display_name"
                maxLength={80}
                defaultValue={p.display_name}
              />
            </label>
            <label>
              {t("Interface language", "Язык интерфейса")}
              <select name="mode" defaultValue={p.mode}>
                <option value="ru">Русский</option>
                <option value="en">English</option>
                <option value="both">English / Русский</option>
              </select>
            </label>
            <label>
              {t("Theme", "Оформление")}
              <select name="theme" defaultValue={p.theme}>
                <option value="auto">{t("System", "Системное")}</option>
                <option value="light">{t("Light", "Светлое")}</option>
                <option value="dark">{t("Dark", "Тёмное")}</option>
              </select>
            </label>
            {([["preferred_address","How should we address you?","Как к тебе обращаться?",80],["interests","Interests","Интересы",180],["favourite_food","Favourite dish for café practice","Любимое блюдо для практики в кафе",80],["learning_goal","Learning goal","Цель обучения",180],["study_schedule","Study schedule","Расписание занятий",120]] as const).map(([name,en,ru,max])=><label key={name}>{t(en,ru)}<input name={name} maxLength={max} defaultValue={p[name]}/></label>)}
            <label>{t("Usual lesson length","Обычная длительность урока")}<select defaultValue={p.preferred_minutes} name="preferred_minutes"><option value="45">45 {t("min","мин")}</option><option value="30">30 {t("min","мин")}</option></select></label>
            <button>{t("Save preferences", "Сохранить настройки")}</button>
          </form>
        </details>
      )}
    </main>
  );
}
