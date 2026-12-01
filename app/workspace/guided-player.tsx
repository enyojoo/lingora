"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { AudioButton } from "../activities";
import type { LessonState, Round } from "../../lib/guided";
import { followingUnit, guidedPath } from "../../lib/course-sequence";
import { lessonSteps } from "../../lib/activities";
import { translator, stages, type Mode, type Translate } from "../../lib/demo";
import { lessonMove, lessonSnapshot } from "./guided-actions";
import { predictMove, routeFor } from "../../lib/guided-optimistic";
import { Icon, type IconName } from "../icons";
import { translit } from "../../lib/translit";

function Task({
  round,
  t,
  active,
  alone,
  sameDevice,
  onDone,
}: {
  round: Round;
  t: Translate;
  active: boolean;
  alone: boolean;
  sameDevice: boolean;
  onDone: () => void;
}) {
  const lang = round.lang ?? "en";
  const native = lang === "en" ? "ru" : "en";
  const [reveal, setReveal] = useState(false);
  const [choice, select] = useState<number | null>(null);
  const [tokens, setTokens] = useState<number[]>([]);
  const [covered, setCovered] = useState(
    Boolean(sameDevice && round.choices && active)
  );
  const wordOrder = round.order ?? [];
  const assembled = tokens.map((i) => wordOrder[i]).join(" ");
  const correct = round.choices
    ? choice === round.correct
    : round.order
      ? assembled === wordOrder.join(" ")
      : true;
  const menuAlt =
    round.menuCaption ??
    (round.picture === "menu"
      ? ([
          "Menu: tomato soup, carrot salad, orange juice and water.",
          "Меню: томатный суп, морковный салат, апельсиновый сок и вода.",
        ] as const)
      : ([
          "Three people: smiling with raised arms, yawning, and clasping hands with a furrowed brow.",
          "Три человека: улыбается с поднятыми руками, зевает и хмурится со сцепленными руками.",
        ] as const));

  return (
    <>
      {alone && round.soloCue && (
        <p className="line" role="status">
          {t(...round.soloCue)}
        </p>
      )}
      <p className="round-prompt">{t(...round.task)}</p>
      {round.picture && (
        <Image
          src={
            round.picture === "menu"
              ? "/lesson-menu.webp"
              : "/lesson-feelings.webp"
          }
          alt={t(...menuAlt)}
          width={960}
          height={420}
          style={{ width: "100%", height: "auto" }}
        />
      )}
      {round.audio && (
        <>
          <AudioButton t={t} phrase={round.audio} language={lang} />
          <details>
            <summary>{t("Transcript", "Текст записи")}</summary>
            <p lang={lang}>{round.audio}</p>
            {lang === "ru" && (
              <p className="translit">
                {t("Reads like", "Читается как")}: {translit(round.audio)}
              </p>
            )}
          </details>
        </>
      )}
      {round.model && (
        <>
          <p lang={native}>{round.model[1]}</p>
          <button className="ghost" aria-expanded={reveal} onClick={() => setReveal(!reveal)}>
            {lang === "ru"
              ? t("Russian model", "Образец на русском")
              : t("English model", "Образец на английском")}
          </button>
          {reveal && (
            <>
              <p lang={lang} className={lang === "ru" ? "target-ru" : undefined}>
                {round.model[0]}
              </p>
              {round.translit && (
                <p className="translit">
                  {t("Reads like", "Читается как")}: {round.translit}
                </p>
              )}
              <AudioButton t={t} phrase={round.model[0]} language={lang} />
            </>
          )}
        </>
      )}
      {covered ? (
        <button className="primary" type="button" onClick={() => setCovered(false)}>
          {t("Pass the screen to your partner", "Передай экран партнёру")}
        </button>
      ) : (
        <>
          {round.choices && (
            <div className="choice-grid">
              {round.choices.map((answer, i) => (
                <button
                  className={
                    "choice" +
                    (choice === i ? (i === round.correct ? " right" : " wrong") : "")
                  }
                  disabled={!active}
                  key={answer}
                  aria-pressed={choice === i}
                  onClick={() => select(i)}
                >
                  {answer}
                </button>
              ))}
            </div>
          )}
          {round.order && (
            <>
              <div className="choice-grid">
                {wordOrder
                  .map((_, i) => wordOrder.length - 1 - i)
                  .map((i) => (
                    <button
                      className="choice"
                      disabled={!active || tokens.includes(i)}
                      key={i}
                      onClick={() => setTokens([...tokens, i])}
                    >
                      {wordOrder[i]}
                    </button>
                  ))}
              </div>
              <p className="assembled" aria-live="polite">{assembled}</p>
              <button
                disabled={!active || !tokens.length}
                onClick={() => setTokens([])}
              >
                {t("Start sentence again", "Собрать заново")}
              </button>
            </>
          )}
          {(choice !== null ||
            (wordOrder.length > 0 && tokens.length === wordOrder.length)) && (
            <p className={"feedback " + (correct ? "good" : "try")} role="status">
              <Icon name={correct ? "sparkles" : "idea"} size={18} />
              {correct
                ? t("That fits.", "Верно.")
                : t(
                    "Try again. Use the model or transcript for a clue.",
                    "Попробуй ещё раз. Образец или текст записи поможет."
                  )}
            </p>
          )}
          <button
            className="primary"
            disabled={!active || !correct}
            onClick={onDone}
          >
            {round.stage === "reflection"
              ? t("Finish lesson", "Завершить урок")
              : round.choices || round.order
                ? t("Continue", "Дальше")
                : t("I practised this · Continue", "Готово · Дальше")}
          </button>
        </>
      )}
    </>
  );
}

/** The two server calls the lesson makes. Replaceable so the lesson can be exercised without a server. */
export type LessonApi = {
  move: (
    journey: string,
    unit: string,
    revision: number,
    action: string,
    minutes: 30 | 45
  ) => Promise<{ stale: boolean; state: LessonState | null }>;
  snapshot: (journey: string, unit: string) => Promise<LessonState | null>;
};
const serverApi: LessonApi = {
  move: lessonMove as LessonApi["move"],
  snapshot: lessonSnapshot,
};

/** What the teacher sees while the learner works alone: where they are, not a dead end. */
function TeacherStatus({
  t,
  name,
  s,
  route,
  index,
}: {
  t: Translate;
  name: string;
  s: LessonState | null;
  route: Round[];
  index: number;
}) {
  const results = Object.entries(s?.results ?? {});
  const practised = results.filter(([, v]) => v === "done").length;
  const skipped = results.filter(([, v]) => v === "skipped");
  if (!s?.started)
    return (
      <section className="stage-card finish teacher-status">
        <span className="big" aria-hidden="true"><Icon name="book" size={48} /></span>
        <h2>{t(name + " has not started this lesson yet", name + " ещё не начинал(а) этот урок")}</h2>
        <p>{t("Prepare with the guide below, or rehearse the lesson privately.", "Подготовьтесь по руководству ниже или просмотрите ход урока.")}</p>
      </section>
    );
  if (s.finished) {
    const stagesSkipped = [...new Set(skipped.map(([id]) => id.split(".")[0]))].map((st) => {
      const at = lessonSteps.indexOf(st as (typeof lessonSteps)[number]);
      return at < 0 ? st : t(...(stages[at] as [string, string]));
    });
    return (
      <section className="stage-card finish teacher-status">
        <span className="big" aria-hidden="true"><Icon name="party" size={48} /></span>
        <h2>{t("Lesson complete", "Урок завершён")}</h2>
        <p>
          {t("Practised", "Пройдено")} {practised} · {t("Skipped", "Пропущено")} {skipped.length}
        </p>
        {stagesSkipped.length > 0 && (
          <p className="hint" style={{ textAlign: "center" }}>
            {t("Skipped in", "Пропуски")}: {stagesSkipped.join(", ")}
          </p>
        )}
      </section>
    );
  }
  const round = route[Math.max(0, index)];
  const at = round ? lessonSteps.indexOf(round.stage) : -1;
  return (
    <section className="stage-card teacher-status">
      <div className="stepper" role="progressbar" aria-valuemin={1} aria-valuemax={route.length} aria-valuenow={index + 1} aria-label={t("Lesson progress", "Прогресс урока")}>
        {route.map((r, i) => (
          <i key={r.id} className={i < index ? "done" : i === index ? "now" : ""} />
        ))}
      </div>
      <h2>{t(name + " is on round " + (index + 1) + " of " + route.length, name + ": раунд " + (index + 1) + " из " + route.length)}</h2>
      <p>
        {at >= 0 && <>{t(...(stages[at] as [string, string]))} · </>}
        {t("Practised", "Пройдено")} {practised} · {t("Skipped", "Пропущено")} {skipped.length} · {s.minutes} {t("min", "мин")}
      </p>
      <p className="hint" style={{ textAlign: "left" }}>{t("This updates by itself while they study.", "Это обновляется само, пока ученик занимается.")}</p>
    </section>
  );
}

export function GuidedLesson({
  journey,
  unit,
  teacher,
  mode,
  initial,
  rounds,
  preferredMinutes,
  personalCue,
  materials,
  partnerName = null,
  partnerOnline = false,
  resumeStage = null,
  api,
}: {
  preferredMinutes: 30 | 45;
  personalCue: string;
  materials: { id: string; kind: string; en: string; ru: string }[];
  journey: string;
  unit: string;
  teacher: boolean;
  mode: Mode;
  initial: LessonState | null;
  rounds: Round[];
  partnerName?: string | null;
  partnerOnline?: boolean;
  /** Stage an unfinished lesson reached, so "Begin lesson" picks up there. */
  resumeStage?: string | null;
  api?: LessonApi;
}) {
  const t = translator(mode);
  const actions = api ?? serverApi;
  const [s, save] = useState(initial);
  const [minutes, duration] = useState<30 | 45>(preferredMinutes);
  const [error, report] = useState("");
  const [preview, inspect] = useState<number | null>(null);
  const [same, shareDevice] = useState(false);
  const prevSocial = useRef(initial?.social ?? "alone");
  const [soloBanner, setSoloBanner] = useState("");
  // The server's own copy of the lesson, the calls waiting to be sent in order, and a counter that
  // drops waiting calls when the server disagrees with what was shown.
  const confirmed = useRef<LessonState | null>(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const inFlight = useRef(0);
  const epoch = useRef(0);

  useEffect(() => {
    if (
      prevSocial.current === "joined" &&
      s?.social === "alone" &&
      s.started &&
      !s.finished
    ) {
      setSoloBanner(
        t(
          "Your partner left. Continue at your own pace.",
          "Партнёр вышел. Продолжай в своём темпе."
        )
      );
    }
    if (s?.social) prevSocial.current = s.social;
  }, [s, t]);

  useEffect(() => {
    let live = true,
      running = false;
    async function refresh() {
      // While our own taps are still being saved, the screen is ahead of the server: leave it alone.
      if (!live || running || document.hidden || inFlight.current > 0) return;
      running = true;
      try {
        const fresh = await actions.snapshot(journey, unit);
        if (live && fresh && inFlight.current === 0) {
          if (!confirmed.current || fresh.revision > confirmed.current.revision) confirmed.current = fresh;
          save((old) => (!old || fresh.revision > old.revision ? fresh : old));
        }
      } catch {
        /* The next poll retries. */
      } finally {
        running = false;
      }
    }
    const client = api
      ? null
      : createBrowserClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
        );
    const channel = client
      ?.channel("guided-" + journey + "-" + unit)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "guided_lessons",
          filter: "journey_id=eq." + journey,
        },
        refresh
      )
      .subscribe();
    const timer = setInterval(refresh, 4000);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      if (client && channel) void client.removeChannel(channel);
    };
  }, [journey, unit, actions, api]);

  /**
   * Applies the action on screen at once, then saves it in the background in order. If the server
   * disagrees (the partner moved first, or the save failed) the screen goes back to the server's version.
   */
  function move(action: string) {
    const next = predictMove(s, rounds, action, { teacher, minutes, resumeStage });
    if (!next) return;
    report("");
    save(next);
    inFlight.current += 1;
    const mine = epoch.current;
    queue.current = queue.current.then(async () => {
      if (mine !== epoch.current) return;
      try {
        const result = await actions.move(journey, unit, confirmed.current?.revision ?? 0, action, minutes);
        if (mine !== epoch.current) return;
        if (result.state) confirmed.current = result.state;
        if (result.stale) {
          epoch.current += 1;
          inFlight.current = 0;
          if (result.state) save(result.state);
          report(
            t(
              "Your partner changed the session. Showing the saved round.",
              "Партнёр изменил занятие. Открыт сохранённый раунд."
            )
          );
          return;
        }
        inFlight.current -= 1;
        if (inFlight.current === 0 && result.state) save(result.state);
      } catch {
        epoch.current += 1;
        inFlight.current = 0;
        try {
          const fresh = await actions.snapshot(journey, unit);
          confirmed.current = fresh;
          save(fresh);
        } catch {
          /* keep what is shown; the next poll corrects it */
        }
        report(
          t(
            "Could not save. Your round is here. Please retry.",
            "Сохранение не удалось. Раунд открыт. Попробуй ещё раз."
          )
        );
      }
    });
  }

  const social = s?.social ?? "alone";
  const joined = social === "joined";
  const pending = social === "offer" || social === "invite";
  const received = teacher ? social === "invite" : social === "offer";
  const route = routeFor(rounds, (s?.started ? s.minutes : minutes) as 30 | 45);
  const index = route.findIndex((r) => r.id === s?.round_id);
  const round = route[preview ?? Math.max(0, index)];
  const isPreview = teacher && preview !== null;
  const alone = social === "alone" && !same;
  const allowed =
    isPreview ||
    (!teacher && !s?.teacher_leads) ||
    (teacher && joined && s?.teacher_leads && round.stage !== "reflection");
  const stageMaterials = materials.filter((m) => {
    const stage =
      m.kind === "word"
        ? "words"
        : m.kind === "exercise"
          ? "practice"
          : "conversation";
    return round.stage === stage;
  });
  const next = followingUnit(unit);
  const name = partnerName || t("Your partner", "Ваш партнёр");
  // Studying together is offered only when the other person is around to say yes.
  const canInvite = social === "alone" && partnerOnline;
  const showSameScreen = !teacher && !joined;
  const hasRow = canInvite || pending || joined || showSameScreen;

  return (
    <>
      {hasRow && (
        <section className="study-row" aria-label={t("Study together", "Заниматься вместе")}>
          {canInvite && (
            <>
              <span className="study-note">
                <i className="online-dot inline" /> {name} {t("is online", "в сети")}
              </span>
              <button className="compact" onClick={() => move("invite")}>
                <Icon name="together" size={18} /> {t("Study this lesson together", "Заниматься этим уроком вместе")}
              </button>
            </>
          )}
          {pending && (
            <>
              <span className="study-note" role="status">
                {received
                  ? t(name + " would like to study this lesson together.", name + " предлагает заниматься этим уроком вместе.")
                  : t("Invitation sent. You can keep studying.", "Приглашение отправлено. Можно продолжать занятие.")}
              </span>
              {received && (
                <button
                  className="compact primary"
                  onClick={() => {
                    inspect(null);
                    move("accept");
                  }}
                >
                  {t("Join lesson", "Присоединиться")}
                </button>
              )}
              <button className="compact" onClick={() => move("leave")}>
                {received ? t("Decline", "Отклонить") : t("Cancel invitation", "Отменить приглашение")}
              </button>
            </>
          )}
          {joined && (
            <>
              <span className="study-note">
                <Icon name="together" size={18} />{" "}
                {s?.teacher_leads
                  ? t("Teacher is guiding", "Ведёт преподаватель")
                  : t("Learner is guiding", "Ведёт тот, кто учится")}
              </span>
              {!teacher && (
                <button className="compact" onClick={() => move("handover")}>
                  {s?.teacher_leads
                    ? t("Take back the lead", "Снова вести занятие")
                    : t("Let teacher guide", "Передать управление")}
                </button>
              )}
              <button className="compact" onClick={() => move("leave")}>
                {t("Leave shared session", "Закончить совместное занятие")}
              </button>
            </>
          )}
          {showSameScreen && (
            <label className="study-same">
              <input type="checkbox" checked={same} onChange={(e) => shareDevice(e.target.checked)} />{" "}
              {t("We’re sharing one screen", "Мы за одним экраном")}
            </label>
          )}
        </section>
      )}
      {soloBanner && (
        <p className="line" role="status">
          {soloBanner}
        </p>
      )}
      {teacher && !joined && (
        <button className="ghost" onClick={() => inspect(preview === null ? 0 : null)}>
          {preview === null
            ? t("Rehearse lesson privately", "Просмотреть ход урока")
            : t("Close rehearsal", "Закрыть просмотр")}
        </button>
      )}
      {teacher && !joined && !isPreview ? (
        <TeacherStatus t={t} name={name} s={s} route={route} index={index} />
      ) : !isPreview && (!s?.started || s.finished) ? (
        <section className="stage-card finish">
          {s?.finished && (
            <>
              <span className="big" aria-hidden="true"><Icon name="party" size={56} /></span>
              <h2>{t("Lesson complete", "Урок завершён")}</h2>
              <p>
                {t("Practised", "Пройдено")} ·{" "}
                {Object.values(s.results).filter((x) => x === "done").length}{" "}
                {t("Skipped", "Пропущено")} ·{" "}
                {Object.values(s.results).filter((x) => x === "skipped").length}
              </p>
              {next && (
                <Link className="primary" href={guidedPath(journey, next)}>
                  {t("Continue to the next unit", "Перейти к следующему занятию")} →
                </Link>
              )}
            </>
          )}
          {!teacher ? (
            <>
              {!s?.finished && (
                <span className="big" aria-hidden="true"><Icon name="book" size={56} /></span>
              )}
              <p>{t("Choose your session length", "Выбери длительность занятия")}</p>
              <div className="length-pick">
                {([30, 45] as const).map((n) => (
                  <button
                    key={n}
                    aria-pressed={minutes === n}
                    onClick={() => duration(n)}
                  >
                    {n}
                    <small>
                      {n === 30 ? t("quick", "коротко") : t("full", "полностью")} ·{" "}
                      {t("min", "мин")}
                    </small>
                  </button>
                ))}
              </div>
              <button className="primary" onClick={() => move("begin")}>
                {s?.finished
                  ? t("Study again", "Пройти ещё раз")
                  : t("Begin lesson", "Начать урок")}
              </button>
            </>
          ) : (
            <p>
              {t(
                "The learner starts the lesson. You can prepare using the guide below.",
                "Урок начинает тот, кто учится. Можно подготовиться по руководству ниже."
              )}
            </p>
          )}
        </section>
      ) : (
        (!teacher || joined || isPreview) && (
          <section className="stage-card">
            <div
              className="stepper"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={route.length}
              aria-valuenow={(preview ?? index) + 1}
              aria-label={t("Lesson progress", "Прогресс урока")}
            >
              {route.map((r, i) => (
                <i
                  key={r.id}
                  className={
                    i < (preview ?? index) ? "done" : i === (preview ?? index) ? "now" : ""
                  }
                />
              ))}
            </div>
            <div className="between">
              <span className="stage-chip">
                <Icon name={(["sun", "layers", "headphones", "puzzle", "drama", "together", "moon"] as IconName[])[lessonSteps.indexOf(round.stage)]} size={16} />{" "}
                {t(...(stages[lessonSteps.indexOf(round.stage)] as [string, string]))}
              </span>
              <small>
                {(preview ?? index) + 1} / {route.length} · {s?.minutes ?? minutes}{" "}
                {t("min", "мин")}
              </small>
            </div>
            {(teacher || same || joined) && round.partner && (
              <p className="line">
                {t("Partner’s turn", "Роль партнёра")} · {t(...round.partner)}
              </p>
            )}
            {personalCue &&
              round.stage === "conversation" &&
              !joined &&
              !same && (
                <p>
                  {t(
                    "Work this detail into your answer if you like",
                    "Можно использовать эту деталь в своём ответе"
                  )}{" "}
                  · {personalCue}
                </p>
              )}
            {stageMaterials.length > 0 && (
              <details>
                <summary>{t("From your teacher", "От преподавателя")}</summary>
                {stageMaterials.map((m) => (
                  <p key={m.id}>
                    {m.en} · {m.ru}
                  </p>
                ))}
              </details>
            )}
            <Task
              key={round.id + String(isPreview) + String(same)}
              round={round}
              t={t}
              active={!!allowed}
              alone={alone}
              sameDevice={same && !joined}
              onDone={() =>
                isPreview
                  ? inspect((preview! + 1) % route.length)
                  : move("done")
              }
            />
            {isPreview ? (
              <button className="ghost" onClick={() => inspect((preview! + 1) % route.length)}>
                {t("Preview next round", "Следующий раунд")}
              </button>
            ) : (
              <button className="ghost" disabled={!allowed} onClick={() => move("skipped")}>
                {t("Skip this round", "Пропустить раунд")}
              </button>
            )}
            {!allowed && (
              <p>
                {t(
                  "Your partner controls the next step.",
                  "Следующий шаг выбирает партнёр."
                )}
              </p>
            )}
          </section>
        )
      )}
      {/* Only problems are shown here: saving is silent. */}
      <p role="status">{error}</p>
    </>
  );
}
