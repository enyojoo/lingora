"use client";
import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { assignedSteps, assignmentLabels } from "../../lib/study";
import { translator, type Mode, type Translate } from "../../lib/demo";
import {
  assign,
  submitWork,
  withdrawWork,
  giveFeedback,
  discardPendingVoice,
} from "./homework-actions";
import { Recorder } from "./recorder";
import { Icon } from "../icons";
import { Select, lessonOptions } from "../select";
import { DatePicker } from "../date-picker";
import { EmptyArt } from "../art";
import { dueLabel } from "../../lib/homework-view";
export type HomeworkItem = {
  pendingVoice: boolean;
  id: string;
  lesson_id: string;
  activity_id: (typeof assignedSteps)[number];
  prompt: string;
  /** Optional day it is due (YYYY-MM-DD). */
  due_on?: string | null;
  submissions: {
    body: string;
    response_id: string;
    voice_path: string | null;
    withdrawn: boolean;
    teacher_feedback: { body: string } | null;
  } | null;
};
type Lesson = { id: string; en: string; ru: string };
function useMutation(t: Translate) {
  const [busy, start] = useTransition(),
    [message, say] = useState("");
  function run(fn: () => Promise<void>) {
    start(async () => {
      say("");
      try {
        await fn();
        say(t("Saved", "Сохранено"));
      } catch {
        say(
          t(
            "Could not save. Your draft is here. Retry when connected.",
            "Не удалось сохранить. Черновик остался здесь. Повтори при подключении."
          )
        );
      }
    });
  }
  return { busy, message, run };
}
function Task({
  journey,
  item,
  teacher,
  t,
  lesson,
  today,
  ru,
}: {
  journey: string;
  item: HomeworkItem;
  teacher: boolean;
  t: Translate;
  lesson: Lesson;
  today: string;
  ru: boolean;
}) {
  const { busy, message, run } = useMutation(t),
    [clip, setClip] = useState<File | null>(null),
    [consent, allow] = useState(false),
    [answer, setAnswer] = useState(""),
    [feedback, setFeedback] = useState(
      item.submissions?.teacher_feedback?.body || ""
    ),
    [confirm, ask] = useState(false);
  const sub = item.submissions;
  return (
    <article className="panel hw">
      <div className="between">
        <span className="chip gold">
          <Icon name="homework" size={15} />{" "}
          {t(
            ...(assignmentLabels[assignedSteps.indexOf(item.activity_id)] as [
              string,
              string
            ])
          )}
        </span>
        <span
          className={
            "chip " + (sub?.teacher_feedback ? "" : sub && !sub.withdrawn ? "rose" : "")
          }
        >
          {sub && !sub.withdrawn
            ? sub.teacher_feedback
              ? <><Icon name="done" size={15} /> {t("Feedback received", "Есть комментарий")}</>
              : <><Icon name="send" size={15} /> {t("Submitted", "Отправлено")}</>
            : teacher
              ? <><Icon name="hourglass" size={15} /> {t("Waiting for your partner", "Ждём ответ партнёра")}</>
              : <><Icon name="edit" size={15} /> {t("To do", "Нужно сделать")}</>}
        </span>
      </div>
      <h2>{t(lesson.en, lesson.ru)}</h2>
      {item.due_on && !(sub && !sub.withdrawn) && (() => {
        const due = dueLabel(item.due_on, today, ru);
        return (
          <p className="hw-due">
            <span className={"chip " + (due.late ? "rose" : "")}>
              <Icon name="clock" size={14} /> {due.text}
            </span>
          </p>
        );
      })()}
      <p className="preserve">{item.prompt}</p>
      <Link
        className="btn"
        href={
          "/workspace/" +
          journey +
          "/" +
          item.lesson_id +
          "?activity=" +
          item.activity_id
        }
      >
        {t("Open assigned activity", "Открыть упражнение")} →
      </Link>
      {sub && !sub.withdrawn ? (
        <>
          <h3>{t("Submitted answer", "Отправленный ответ")}</h3>
          <p className="preserve">{sub.body}</p>
          {sub.voice_path && (
            <audio
              controls
              preload="none"
              aria-label={t("Submitted recording", "Отправленная запись")}
              src={"/workspace/" + journey + "/homework/" + item.id + "/audio"}
            />
          )}
          {teacher ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(() =>
                  giveFeedback(journey, item.id, sub.response_id, feedback)
                );
              }}
            >
              <label>
                {t("Teacher feedback", "Комментарий преподавателя")}
                <textarea
                  required
                  maxLength={4000}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy} aria-busy={busy}>
                {t("Save feedback", "Сохранить комментарий")}
              </button>
            </form>
          ) : (
            <>
              {sub.teacher_feedback ? (
                <blockquote className="note-bubble">
                  <small><Icon name="mail" size={14} /> {t("Teacher feedback", "Комментарий преподавателя")}</small>
                  <p className="preserve">{sub.teacher_feedback.body}</p>
                </blockquote>
              ) : (
                <p className="hint">{t("Awaiting feedback", "Ожидает комментария")}</p>
              )}
              <button disabled={busy} onClick={() => ask(!confirm)}>
                {t("Withdraw answer", "Отозвать ответ")}
              </button>
              {confirm && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await withdrawWork(journey, item.id, sub.response_id);
                      ask(false);
                      setAnswer("");
                      setClip(null);
                      allow(false);
                    })
                  }
                >
                  {t(
                    "Delete answer, recording and feedback",
                    "Удалить ответ, запись и комментарий"
                  )}
                </button>
              )}
            </>
          )}
        </>
      ) : teacher ? (
        <p>{t("Awaiting learner response", "Ожидает ответа ученика")}</p>
      ) : sub?.withdrawn ? (
        <button
          disabled={busy}
          onClick={() =>
            run(() => withdrawWork(journey, item.id, sub.response_id))
          }
        >
          {t("Finish deletion", "Завершить удаление")}
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData();
            form.set("answer", answer);
            if (clip && consent) {
              form.set("voice", clip);
              form.set("consent", "yes");
            }
            run(async () => {
              await submitWork(journey, item.id, form);
              setClip(null);
              allow(false);
              setAnswer("");
            });
          }}
        >
          <label>
            {t("Written answer", "Письменный ответ")}
            <textarea
              value={answer}
              maxLength={4000}
              onChange={(e) => setAnswer(e.target.value)}
            />
          </label>
          {item.pendingVoice && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => discardPendingVoice(journey, item.id))}
            >
              {t(
                "Discard previously uploaded draft",
                "Удалить загруженный ранее черновик"
              )}
            </button>
          )}
          <Recorder
            t={t}
            disabled={busy}
            onClip={(f) => {
              setClip(f);
              allow(false);
            }}
          />
          {clip && (
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => allow(e.target.checked)}
              />
              {t(
                "Share this recording with my teacher",
                "Поделиться этой записью с преподавателем"
              )}
            </label>
          )}
          <button
            className="primary"
            disabled={busy || (!answer.trim() && !clip) || (!!clip && !consent)}
           aria-busy={busy}>
            {t("Submit answer", "Отправить ответ")}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </article>
  );
}
export function Homework({
  journey,
  teacher,
  mode,
  items,
  lessons,
  today,
}: {
  journey: string;
  teacher: boolean;
  mode: Mode;
  items: HomeworkItem[];
  lessons: Lesson[];
  /** The viewer's calendar day, so "due today" means their today. */
  today: string;
}) {
  const t = translator(mode),
    { busy, message, run } = useMutation(t),
    request = useRef(""),
    formRef = useRef<HTMLFormElement>(null);
  return (
    <main className="reader">
      <Link className="back" href="/workspace"><Icon name="back" size={18} /> {t("Course map", "Карта курса")}</Link>
      <p className="kicker">{teacher ? t("Teacher", "Преподаватель") : t("Practice at home", "Практика дома")}</p>
      <h1>{teacher ? t("Assignments and feedback", "Задания и комментарии") : t("Homework", "Домашнее задание")}</h1>
      <p className="intro">
        {teacher
          ? t("Set a small task, read their answer, reply kindly.", "Дай небольшое задание, прочитай ответ, ответь тепло.")
          : t("Small tasks from your teacher. Answer in writing or with your voice, whichever is easier.", "Небольшие задания от преподавателя. Отвечай письменно или голосом - как удобнее.")}
      </p>
      {teacher && (
        <details className="panel" open={!items.length}>
          <summary><Icon name="plus" size={18} /> {t("New assignment", "Новое задание")}</summary>
        <form
          className="settings"
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            request.current ||= crypto.randomUUID();
            run(async () => {
              await assign(journey, request.current, form);
              request.current = "";
              formRef.current?.reset();
            });
          }}
        >
          <label>
            {t("Lesson", "Урок")}
            <Select name="lesson" label={t("Lesson", "Урок")} options={lessonOptions(lessons, t)} />
          </label>
          <label>
            {t("Activity", "Упражнение")}
            <Select
              name="step"
              label={t("Activity", "Упражнение")}
              options={assignedSteps.map((s, i) => ({
                value: s,
                label: t(...(assignmentLabels[i] as [string, string])),
              }))}
            />
          </label>
          <div className="field">
            <span className="field-label">{t("Due date (optional)", "Срок сдачи (необязательно)")}</span>
            <DatePicker
              label={t("Due date", "Срок сдачи")}
              placeholder={t("No due date", "Без срока")}
              mode={mode}
              today={today}
              min={today}
              name="due"
              clearable
            />
          </div>
          <label>
            {t("Instructions for the learner", "Задание для ученика")}
            <textarea required maxLength={2000} name="prompt" />
          </label>
          <button disabled={busy} className="primary" aria-busy={busy}>
            {t("Assign activity", "Назначить упражнение")}
          </button>
          <p role="status">{message}</p>
        </form>
        </details>
      )}
      {!items.length && (
        <div className="empty">
          <EmptyArt kind="tasks" />
          <p>{t("No assignments yet.", "Заданий пока нет.")}</p>
        </div>
      )}
      {items.map((item) => (
        <Task
          key={item.id + (item.submissions?.response_id || "draft")}
          journey={journey}
          teacher={teacher}
          item={item}
          t={t}
          lesson={lessons.find((l) => l.id === item.lesson_id)!}
          today={today}
          ru={mode === "ru"}
        />
      ))}
    </main>
  );
}
