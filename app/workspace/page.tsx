import { courseSequence, guidedPath, russianFullSequence } from "../../lib/course-sequence";
import Link from "next/link";
import { getWorkspace, getWorkspaceProfile } from "../../lib/workspace";
import { course } from "../../lib/course";
import { activityFor, dailyCard } from "../../lib/discover";
import { Bilingual } from "../bilingual-text";
import { Icon, IconBadge, type IconName } from "../icons";
import { DailyArt, LessonArt } from "../art";
import { translator, toMode } from "../../lib/demo";
import { QuickPractice } from "./quick-practice";
import { NativeChooser, PartnerInvite, RoleChooser } from "./pairing";
import { Ideas } from "./insights/ideas";
import { buildIdeas, type SharedInsights } from "../../lib/care-view";
import { russianLayer, russianUnitIds } from "../../lib/guided-ru";
import { TodayCard } from "./today";
import { dayIn, gameOfTheDay } from "../../lib/today";
import { TeacherPulse } from "./teacher-pulse";
import { parseActivity, type LearnerActivity } from "../../lib/teacher-view";
import { learnerHomework, teacherHomework, type HomeworkSummaryItem } from "../../lib/homework-view";
import { loadOpenDuel } from "../../lib/duel-open";

import { titled } from "../../lib/locale-server";
export default async function Dashboard() {
  const { db, user, state } = await getWorkspace();
  const journeyId = state?.journey;
  const learning = state?.role === "learn";
  const nowIso = new Date().toISOString();
  // The learner's review queue: counted on the server, so the Today card needs no extra round trip.
  const count = (q: PromiseLike<{ count: number | null; error: unknown }>) =>
    Promise.resolve(q).then((r) => (r.error ? 0 : (r.count ?? 0)));
  const reviews = (extra?: (q: ReturnType<typeof dueBase>) => ReturnType<typeof dueBase>) => {
    const base = dueBase();
    return count(extra ? extra(base) : base);
  };
  function dueBase() {
    return db.from("vocabulary_reviews").select("term", { count: "exact", head: true }).eq("journey_id", journeyId!);
  }
  const teaching = state?.role === "teach";
  const [profile, journeys, progress, invites, care, reviewCounts, homework, activity, openDuel] = await Promise.all([
    getWorkspaceProfile(),
    journeyId
      ? db.from("learning_journeys").select("id,teacher_id,learner_id,source_lang").eq("id", journeyId)
      : { data: [], error: null },
    journeyId
      ? db.from("lesson_progress").select("unit_id,completed_at,updated_at").eq("journey_id", journeyId)
          .order("updated_at", { ascending: false })
      : { data: [], error: null },
    journeyId
      ? db.from("guided_lessons").select("unit_id,social").eq("journey_id", journeyId)
          .in("social", ["invite", "offer", "joined"])
      : { data: [], error: null },
    state?.partner && journeyId ? loadCare(db, user.id) : null,
    learning && journeyId
      ? Promise.all([
          reviews(),
          reviews((q) => q.lte("due_at", nowIso)),
          reviews((q) => q.lte("due_at", nowIso).eq("source", "mistake")),
        ])
      : Promise.resolve([0, 0, 0] as number[]),
    journeyId ? loadHomework(db, journeyId) : Promise.resolve([] as HomeworkSummaryItem[]),
    teaching && journeyId ? loadActivity(db, journeyId) : Promise.resolve(null),
    state?.partner && journeyId ? loadOpenDuel(db, journeyId, user.id) : Promise.resolve(null),
  ]);
  if (profile.error || journeys.error || progress.error || invites.error)
    throw Error("Could not load workspace");
  const p = profile.data,
    mode = toMode(p?.mode),
    t = translator(mode),
    B = (en: string, ru: string) => <Bilingual text={t(en, ru)} mode={mode} />,
    daily = dailyCard(),
    name = (p?.preferred_address || p?.display_name || "").trim(),
    active = journeys.data?.[0] ?? null,
    paired = Boolean(state?.partner),
    partnerName = state?.partner?.name ?? null;

  const sharedInsights = care?.shared;
  const careName = partnerName || t("your partner", "вашего партнёра");
  const careIdeas = care
    ? buildIdeas({ mode, userId: user.id, shared: care.shared, feedback: care.feedback, partnerNative: state?.partner?.native, myNative: state?.native, count: 2 })
    : [];
  return (
    <main className="home">
      {state && !state.native && <NativeChooser mode={mode} />}
      {state && state.native && !name && (
        <section className="together-bar" role="status">
          <Icon name="user" size={22} />
          <p>{t("Add your name so your partner sees who you are.", "Добавьте имя, чтобы партнёр видел, кто вы.")}</p>
          <Link className="primary" href="/workspace/profile">{t("Add name", "Добавить имя")}</Link>
        </section>
      )}
      {state && state.native && !paired && (
        <>
          {!active && (
            <section className="panel">
              <p className="kicker">Lingora</p>
              <h1>{B("Welcome to your space", "Добро пожаловать в ваше пространство")}</h1>
              <ol className="steps-list">
                <li>{t("Invite your partner below.", "Пригласите партнёра ниже.")}</li>
                <li>{t("They join with the same email, so only they can.", "Партнёр присоединяется с тем же адресом почты, больше никто не сможет.")}</li>
                <li>{t("Choose together who teaches and who learns. Swap any time.", "Вместе выберите, кто преподаёт, а кто учится. Меняйтесь в любой момент.")}</li>
              </ol>
            </section>
          )}
          <PartnerInvite mode={mode} pending={state.pending} />
        </>
      )}
      {state && paired && !state.role && state.journeys.length > 0 && (
        <RoleChooser mode={mode} partnerName={partnerName} />
      )}
      {state && paired && state.journeys.length === 0 && (
        <section className="panel">
          <h2>{B("No course for this pair yet", "Для этой пары пока нет курса")}</h2>
          <p>
            {t(
              "Lingora teaches English and Russian to each other, so it needs one English speaker and one Russian speaker. Together cards and Memories still work.",
              "Lingora учит английскому и русскому друг друга, поэтому нужна пара: говорящий по-английски и говорящий по-русски. Карточки «Вместе» и воспоминания всё равно работают."
            )}
          </p>
        </section>
      )}
      {(active ? [active] : []).map((j) => {
        const teacher = j.teacher_id === user.id;
        const rows = progress.data,
          done = new Set(rows.filter((x) => x.completed_at).map((x) => x.unit_id));
        // en→ru journeys teach Russian: same lessons, mirrored, Month 1 available so far.
        const reversed = j.source_lang === "en";
        const prefix = reversed ? "en-ru-" : "ru-en-";
        const sequence = reversed ? russianFullSequence : courseSequence;
        const lessonList = reversed
          ? russianUnitIds.map((uid) => {
              const src = course.lessons.find((l) => l.id === uid.replace("en-ru-", "ru-en-"))!;
              const layer = russianLayer[uid];
              return { ...src, id: uid, title: layer.title[0], ru: layer.title[1], goal: layer.goal[0], goalRu: layer.goal[1] };
            })
          : course.lessons;
        const total = lessonList.length;
        const monthList = course.months;
        const lessonsDone = [...done].filter((id) => id.startsWith(prefix)).length;
        const resume =
          rows.find((x) => !x.completed_at && x.unit_id.startsWith(reversed ? prefix : ""))?.unit_id ||
          sequence.find((id) => !done.has(id));
        const resumeLesson = resume?.startsWith(prefix)
          ? lessonList.find((l) => l.id === resume)
          : null;
        const currentMonth = resumeLesson
          ? resumeLesson.month
          : resume?.startsWith("review-0")
            ? Number(resume.slice(-1))
            : 6;
        // Today's plan is for the person learning here; their day follows their own time zone.
        const zone = p?.review_timezone || "UTC";
        const today = dayIn(zone);
        const lessonToday = rows.some((x) => x.updated_at && dayIn(zone, x.updated_at) === today);
        const todayGame = gameOfTheDay(today);
        const pendingInvite = invites.data.filter(
          (i) => i.social === (teacher ? "invite" : "offer")
        );
        const shared = invites.data.filter(
          (i) => i.social === "joined"
        );
        const base = "/workspace/" + j.id + "/";
        const tiles: [string, IconName, string, string, string, string][] = [
          [base + "together", "together", "Together", "Вместе", "Cards, games and date missions", "Карточки, игры и свидания", ],
          [base + "games", "play", "Games", "Игры", "Quick games for any lesson, alone or taking turns", "Быстрые игры по любому уроку, в одиночку или по очереди"],
          ["/workspace/insights", "heart", "Know each other", "Узнаём друг друга", "Love languages and personality, shared only if you choose", "Языки любви и личность, видны партнёру только по вашему выбору"],
          [base + "memories", "camera", "Memories", "Воспоминания", "Photos, notes and voice you keep", "Фото, заметки и голос на память", ],
          ...([[base + "homework", "homework", teacher ? "Assignments" : "Homework", teacher ? "Задания" : "Домашнее задание", teacher ? "Set tasks, read answers, reply" : "Tasks, answers and feedback", teacher ? "Давай задания, читай ответы, отвечай" : "Задания, ответы и комментарии"]] as [string, IconName, string, string, string, string][]),
          ...(!teacher
            ? ([[base + "vocabulary", "languages", "My words", "Мои слова", "Review the words you saved", "Повтори сохранённые слова"]] as [string, IconName, string, string, string, string][])
            : []),
          ...([[base + "notes", "lock", "Private notes", "Личные заметки", "Only you can read these", "Это видишь только ты"]] as [string, IconName, string, string, string, string][]),
          ...(!teacher
            ? ([[base + "backup", "download", "Backup", "Копия прогресса", "Download or restore progress", "Скачать или восстановить прогресс"]] as [string, IconName, string, string, string, string][])
            : []),
        ];
        const hello = name
          ? teacher
            ? B("Hello, " + name, "Привет, " + name)
            : B("Hi, " + name + "!", "Привет, " + name + "!")
          : teacher
            ? B("Teacher home", "Для преподавателя")
            : B("My course", "Мой курс");
        return (
          <div className="home" id={"learn-" + j.id} key={j.id}>
            <div className="greet">
              <div>
                <div className="greet-tags">
                  <p className="kicker">
                    {reversed ? B("Russian with love", "Русский с любовью") : B("English with love", "Английский с любовью")}
                  </p>
                  <p className="role-pill">
                    <Icon name={teacher ? "teach" : "book"} size={14} />
                    {teacher ? t("Teaching space", "Пространство преподавателя") : t("Learning space", "Пространство ученика")}
                  </p>
                </div>
                <h1>{hello}</h1>
              </div>
            </div>

            {openDuel && !openDuel.mine && (
              <div className="together-bar" role="status">
                <Icon name="together" size={22} />
                <p>{t((partnerName || "Your partner") + " started a word game for two.", (partnerName || "Партнёр") + " начал(а) игру на двоих.")}</p>
                <Link className="primary rose" href={"/workspace/" + j.id + "/games/duel/" + openDuel.id}>
                  {t("Join", "Присоединиться")} →
                </Link>
              </div>
            )}

            {(pendingInvite.length > 0 || shared.length > 0) && (
              <div className="together-bar" role="status">
                <Icon name="mail" size={22} />
                {pendingInvite.map((i) => (
                  <Link className="primary rose" key={i.unit_id} href={guidedPath(j.id, i.unit_id)}>
                    {teacher
                      ? t("Join your partner’s lesson", "Присоединиться к уроку партнёра")
                      : t("Your teacher is waiting", "Преподаватель ждёт")}{" "}
                    →
                  </Link>
                ))}
                {shared.map((i) => (
                  <Link className="primary rose" key={i.unit_id} href={guidedPath(j.id, i.unit_id)}>
                    {t("Open shared lesson", "Открыть совместный урок")} →
                  </Link>
                ))}
              </div>
            )}

            {!teacher && !j.learner_id && (
              <p className="prompt">
                {t(
                  "Waiting for your teacher space to finish setup.",
                  "Ожидаем завершения настройки пространства."
                )}
              </p>
            )}
            {teacher && !j.learner_id && (
              <p className="prompt">
                {t(
                  "Your partner has not joined yet. You can browse the course and prepare materials.",
                  "Партнёр ещё не присоединился. Можно просматривать курс и готовить материалы."
                )}
              </p>
            )}

            {teacher && j.learner_id && (
              <TeacherPulse
                mode={mode}
                journey={j.id}
                name={partnerName || t("your partner", "ваш партнёр")}
                online={Boolean(state?.partner?.online)}
                activity={activity}
                homework={teacherHomework(homework, today)}
                zone={zone}
                now={new Date()}
              />
            )}

            {!teacher && j.learner_id === user.id && (
              <TodayCard
                homework={{ ...learnerHomework(homework, today), today, href: base + "homework" }}
                mode={mode}
                journey={j.id}
                day={today}
                words={{ saved: reviewCounts[0], due: reviewCounts[1], missed: reviewCounts[2] }}
                lesson={{
                  done: lessonToday,
                  started: Boolean(resumeLesson && rows.some((x) => x.unit_id === resumeLesson.id)),
                  title: resumeLesson ? [resumeLesson.title, resumeLesson.ru] : null,
                  href: resumeLesson ? guidedPath(j.id, resumeLesson.id) : resume ? base + resume : base,
                }}
                game={{
                  id: todayGame,
                  href: base + "games?" + new URLSearchParams({ lesson: resumeLesson?.id ?? lessonList[0].id, game: todayGame }).toString(),
                }}
              />
            )}

            {resumeLesson ? (
              <section className="next" aria-label={t("Next lesson", "Следующий урок")}>
                <div>
                  <div className="next-meta">
                    <span className="chip">
                      {t("Lesson", "Урок")} {resumeLesson.legacyIndex + 1}
                    </span>
                    <span className="chip">
                      {t("Month", "Месяц")} {resumeLesson.month}
                    </span>
                    <span className="chip">
                      <Icon name="clock" size={14} /> {p?.preferred_minutes || 45} {t("min", "мин")}
                    </span>
                  </div>
                  <p className="kicker">
                    {teacher
                      ? B("Prepare next", "Подготовить следующий")
                      : done.has(resumeLesson.id)
                        ? B("Revisit", "Повторить")
                        : B("Up next", "Дальше")}
                  </p>
                  <h2>{B(resumeLesson.title, resumeLesson.ru)}</h2>
                  <p>{B(resumeLesson.goal, resumeLesson.goalRu)}</p>
                  <div className="row">
                    <Link className="primary" href={guidedPath(j.id, resumeLesson.id)}>
                      {teacher
                        ? B("Open lesson guide", "Открыть план урока")
                        : done.has(resumeLesson.id)
                          ? B("Study again", "Пройти ещё раз")
                          : rows.some((x) => x.unit_id === resumeLesson.id)
                            ? B("Continue lesson", "Продолжить урок")
                            : B("Begin lesson", "Начать урок")}
                      <Icon name="next" size={18} />
                    </Link>
                  </div>
                </div>
                <LessonArt />
              </section>
            ) : (
              resume && (
                <section className="next">
                  <div>
                    <p className="kicker">{B("Month review", "Итоги месяца")}</p>
                    <h2>{B("Time to look back", "Время оглянуться назад")}</h2>
                    <div className="row">
                      <Link className="primary" href={base + resume}>
                        {t("Open monthly review", "Открыть итоги месяца")} →
                      </Link>
                    </div>
                  </div>
                </section>
              )
            )}
            {!resume && (
              <p className="prompt">
                {t("You have completed all six months!", "Все шесть месяцев пройдены!")}
              </p>
            )}

            <div className="stats">
              <div className="stat">
                <span className="stat-ico" aria-hidden="true"><Icon name="done" size={26} /></span>
                <div>
                  <b>{lessonsDone} / {total}</b>
                  <span className="sub">{B("lessons completed", "уроков пройдено")}</span>
                </div>
              </div>
              <div className="stat">
                <span className="stat-ico" aria-hidden="true"><Icon name="sprout" size={26} /></span>
                <div>
                  <b>
                    {Math.min(currentMonth, 6)} / 6
                  </b>
                  <span className="sub">
                    {B(course.months[Math.min(currentMonth, 6) - 1][0], course.months[Math.min(currentMonth, 6) - 1][1])}
                  </span>
                </div>
              </div>
              <div className="stat">
                <span className="stat-ico" aria-hidden="true"><Icon name="target" size={26} /></span>
                <div>
                  <b>{teacher ? total - lessonsDone : p?.preferred_minutes || 45}</b>
                  <span className="sub">
                    {teacher
                      ? B("lessons to go", "уроков впереди")
                      : B("minutes per session", "минут на занятие")}
                  </span>
                </div>
              </div>
            </div>

            <section className="daily" id="together" aria-label={t("Daily connection", "Связь дня")}>
              <div>
                <p className="kicker"><Icon name="heart" size={14} /> {B("Today’s question for two", "Вопрос дня для двоих")}</p>
                <h2 lang="en">{daily.en}</h2>
                <p lang="ru">{daily.ru}</p>
              </div>
              <DailyArt />
              <div className="actions">
                <Link
                  className="primary rose"
                  href={
                    base +
                    "together/play?activity=" +
                    activityFor(daily.kind) +
                    "&card=" +
                    daily.id
                  }
                >
                  {t("Answer together", "Ответить вместе")} →
                </Link>
                <Link className="btn" href={base + "together"}>
                  {t("More cards", "Ещё карточки")}
                </Link>
              </div>
            </section>

            {care && (
              <section className="care-home" aria-labelledby="care-title">
                <div className="section-lead">
                  <h2 id="care-title">
                    <Icon name="heart" size={22} /> {t("Show some love to", "Проявите заботу о")} {careName}
                  </h2>
                  <Link href="/workspace/insights">{t("All ideas and your results", "Все идеи и ваши результаты")} →</Link>
                </div>
                {!care.tookAny && (
                  <div className="together-bar" role="status">
                    <Icon name="sparkles" size={22} />
                    <p>{t("Take the 3 minute love language quiz so your partner gets ideas for you too.", "Пройдите опрос о языках любви на 3 минуты, чтобы и партнёр получал идеи для вас.")}</p>
                    <Link className="primary rose" href="/workspace/insights/love">{t("Start", "Начать")}</Link>
                  </div>
                )}
                {!sharedInsights?.love && !sharedInsights?.personality && (
                  <p className="hint" style={{ textAlign: "left", margin: 0 }}>
                    {t(
                      "These ideas are general for now. They become personal once your partner shares their love languages or personality.",
                      "Пока идеи общие. Они станут личными, когда партнёр поделится языками любви или личностью."
                    )}
                  </p>
                )}
                <Ideas mode={mode} items={careIdeas} />
              </section>
            )}

            <div className="tiles">
              {tiles.map(([href, icon, en, ru, subEn, subRu], i) => (
                <Link
                  key={href}
                  href={href}
                  className={"tile" + (i % 3 === 0 ? " rose" : i % 3 === 2 ? " gold" : "")}
                >
                  <IconBadge name={icon} tone={i % 3 === 0 ? "rose" : i % 3 === 2 ? "gold" : "green"} />
                  <strong>{B(en, ru)}</strong>
                  <span className="sub">{B(subEn, subRu)}</span>
                </Link>
              ))}
            </div>

            {(
              <QuickPractice
                mode={mode}
                journey={j.id}
                initial={resumeLesson?.id}
                lessons={lessonList.map((l) => ({ id: l.id, en: l.title, ru: l.ru }))}
              />
            )}

            <section className="map" aria-labelledby={"map-" + j.id}>
              <div className="section-title">
                <h2 id={"map-" + j.id}>{B("Course map", "Карта курса")}</h2>
                <small>
                  {lessonsDone} / {total}
                </small>
              </div>
              {monthList.map(([en, ru], i) => {
                const monthLessons = lessonList.filter((l) => l.month === i + 1);
                const monthDone = monthLessons.filter((l) => done.has(l.id)).length;
                const state =
                  monthDone === monthLessons.length
                    ? "complete"
                    : i + 1 === currentMonth
                      ? "current"
                      : "";
                return (
                  <details
                    key={en}
                    className={"month " + state}
                  >
                    <summary>
                      <span className="month-no" aria-hidden="true">
                        {monthDone === monthLessons.length ? <Icon name="check" size={20} /> : i + 1}
                      </span>
                      <span className="month-title">
                        <b>{t(en, ru)}</b>
                        <small>
                          {monthDone} / {monthLessons.length} {t("lessons", "уроков")}
                        </small>
                      </span>
                      <span className="month-bar" aria-hidden="true">
                        <i style={{ width: (monthDone / monthLessons.length) * 100 + "%" }} />
                      </span>
                    </summary>
                    <div className="nodes">
                      {monthLessons.map((l) => (
                        <Link
                          className={
                            "node" +
                            (done.has(l.id) ? " done" : l.id === resume ? " current" : "")
                          }
                          href={guidedPath(j.id, l.id)}
                          key={l.id}
                        >
                          <span className="n">{done.has(l.id) ? <Icon name="check" size={16} /> : l.legacyIndex + 1}</span>
                          <span className="txt">{t(l.title, l.ru)}</span>
                        </Link>
                      ))}
                      {(
                      <Link
                        className={
                          "node review" +
                          (done.has("review-0" + (i + 1))
                            ? " done"
                            : resume === "review-0" + (i + 1)
                              ? " current"
                              : "")
                        }
                        href={base + "review-0" + (i + 1)}
                      >
                        <span className="n">{done.has("review-0" + (i + 1)) ? <Icon name="check" size={16} /> : <Icon name="star" size={16} />}</span>
                        <span className="txt">{t("Monthly review", "Итоги месяца")}</span>
                      </Link>
                      )}
                    </div>
                  </details>
                );
              })}
            </section>
          </div>
        );
      })}

    </main>
  );
}

async function loadCare(db: Awaited<ReturnType<typeof getWorkspace>>["db"], userId: string) {
  const own = await db.from("insights").select("love_receive,personality").eq("user_id", userId).maybeSingle();
  if (own.error) return null;
  const [partner, feedback] = await Promise.all([
    db.rpc("partner_insights"),
    db.from("care_feedback").select("idea_id,status"),
  ]);
  return {
    tookAny: Boolean(own.data?.love_receive || own.data?.personality),
    shared: partner.data as SharedInsights,
    feedback: feedback.data ?? [],
  };
}

/** Homework with its answers and feedback, for the counts on the home page. Never fails the page. */
async function loadHomework(db: Awaited<ReturnType<typeof getWorkspace>>["db"], journeyId: string): Promise<HomeworkSummaryItem[]> {
  const read = (withDue: boolean) =>
    db
      .from("assignments")
      .select((withDue ? "id,due_on," : "id,") + "submissions(withdrawn,teacher_feedback(body))")
      .eq("journey_id", journeyId);
  let result = await read(true);
  // Without the teacher-view migration there is simply no due date.
  if (result.error?.code === "42703") result = await read(false);
  return result.error ? [] : (result.data as unknown as HomeworkSummaryItem[]);
}

/** The teacher's summary of the learner's study. Null until the teacher-view migration is applied. */
async function loadActivity(db: Awaited<ReturnType<typeof getWorkspace>>["db"], journeyId: string): Promise<LearnerActivity | null> {
  const { data, error } = await db.rpc("learner_activity", { journey: journeyId });
  return error ? null : parseActivity(data);
}

export const generateMetadata = () => titled("Home", "Главная");
