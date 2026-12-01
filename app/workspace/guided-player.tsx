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
}) {
  const t = translator(mode);
  const [s, save] = useState(initial);
  const [minutes, duration] = useState<30 | 45>(preferredMinutes);
  const [busy, working] = useState(false);
  const [error, report] = useState("");
  const [preview, inspect] = useState<number | null>(null);
  const [same, shareDevice] = useState(false);
  const prevSocial = useRef(initial?.social ?? "alone");
  const [soloBanner, setSoloBanner] = useState("");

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
      if (!live || running || document.hidden) return;
      running = true;
      try {
        const fresh = await lessonSnapshot(journey, unit);
        if (live && fresh) {
          save((old) =>
            !old || fresh.revision > old.revision ? fresh : old
          );
        }
      } catch {
        /* Actions report failures; the next poll retries. */
      } finally {
        running = false;
      }
    }
    const client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    );
    const channel = client
      .channel("guided-" + journey + "-" + unit)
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
      void client.removeChannel(channel);
    };
  }, [journey, unit]);

  async function move(action: string) {
    if (busy) return;
    working(true);
    report("");
    try {
      const result = await lessonMove(journey, unit, s?.revision ?? 0, action, minutes);
      if (result.state) {
        const fresh = result.state;
        save((old) => (!old || fresh.revision >= old.revision ? fresh : old));
      }
      if (result.stale)
        report(
          t(
            "Your partner changed the session. Showing the saved round.",
            "Партнёр изменил занятие. Открыт сохранённый раунд."
          )
        );
    } catch {
      report(
        t(
          "Could not save. Your round is here. Please retry.",
          "Сохранение не удалось. Раунд открыт. Попробуй ещё раз."
        )
      );
    } finally {
      working(false);
    }
  }

  const social = s?.social ?? "alone";
  const joined = social === "joined";
  const pending = social === "offer" || social === "invite";
  const received = teacher ? social === "invite" : social === "offer";
  const route = rounds.filter(
    (r) => !r.extra || (s?.started ? s.minutes : minutes) === 45
  );
  const index = route.findIndex((r) => r.id === s?.round_id);
  const round = route[preview ?? Math.max(0, index)];
  const isPreview = teacher && preview !== null;
  const alone = social === "alone" && !same;
  const allowed =
    !busy &&
    (isPreview ||
      (!teacher && !s?.teacher_leads) ||
      (teacher && joined && s?.teacher_leads && round.stage !== "reflection"));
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

  return (
    <>
      <section className="together-bar" aria-label={t("Study together", "Заниматься вместе")}>
        <Icon name="together" size={22} />
        {social === "alone" && (
          <button disabled={busy} onClick={() => move("invite")}>
            {teacher
              ? t("Offer to join lesson", "Предложить заниматься вместе")
              : t("Invite teacher", "Пригласить преподавателя")}
          </button>
        )}
        {pending && (
          <>
            <p role="status">
              {received
                ? t(
                    "Your partner would like to study together.",
                    "Партнёр предлагает заниматься вместе."
                  )
                : t(
                    "Invitation pending. You can keep studying.",
                    "Приглашение отправлено. Можно продолжать занятие."
                  )}
            </p>
            {received && (
              <button
                disabled={busy}
                onClick={() => {
                  inspect(null);
                  void move("accept");
                }}
              >
                {t("Join lesson", "Присоединиться")}
              </button>
            )}
            <button disabled={busy} onClick={() => move("leave")}>
              {received
                ? t("Decline", "Отклонить")
                : t("Cancel invitation", "Отменить приглашение")}
            </button>
          </>
        )}
        {joined && (
          <>
            <p>
              {s?.teacher_leads
                ? t("Teacher is guiding", "Ведёт преподаватель")
                : t("Learner is guiding", "Ведёт ученица")}
            </p>
            {!teacher && (
              <button disabled={busy} onClick={() => move("handover")}>
                {s?.teacher_leads
                  ? t("Take back the lead", "Снова вести занятие")
                  : t("Let teacher guide", "Передать управление")}
              </button>
            )}
            <button disabled={busy} onClick={() => move("leave")}>
              {t("Leave shared session", "Закончить совместное занятие")}
            </button>
          </>
        )}
        {!teacher && !joined && (
          <label>
            <input
              type="checkbox"
              checked={same}
              onChange={(e) => shareDevice(e.target.checked)}
            />{" "}
            {t("We’re sharing one screen", "Мы за одним экраном")}
          </label>
        )}
      </section>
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
      {!isPreview && (!s?.started || s.finished) ? (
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
              <button
                className="primary"
                disabled={busy}
                onClick={() => move("begin")}
               aria-busy={busy}>
                {s?.finished
                  ? t("Study again", "Пройти ещё раз")
                  : t("Begin lesson", "Начать урок")}
              </button>
            </>
          ) : (
            <p>
              {t(
                "The learner starts the lesson. You can prepare using the guide below.",
                "Урок начинает ученица. Можно подготовиться по руководству ниже."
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
                  : void move("done")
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
            {!allowed && !busy && (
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
      <p role="status">{error || (busy ? t("Saving…", "Сохраняем…") : "")}</p>
    </>
  );
}