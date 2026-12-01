"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
export type HomeworkItem = {
  pendingVoice: boolean;
  id: string;
  lesson_id: string;
  activity_id: (typeof assignedSteps)[number];
  prompt: string;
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
  const router = useRouter(),
    [busy, start] = useTransition(),
    [message, say] = useState("");
  function run(fn: () => Promise<void>) {
    start(async () => {
      say("");
      try {
        await fn();
        router.refresh();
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
}: {
  journey: string;
  item: HomeworkItem;
  teacher: boolean;
  t: Translate;
  lesson: Lesson;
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
    <article className="panel">
      <small>
        {t(
          ...(assignmentLabels[assignedSteps.indexOf(item.activity_id)] as [
            string,
            string
          ])
        )}
      </small>
      <h2>{t(lesson.en, lesson.ru)}</h2>
      <p className="preserve">{item.prompt}</p>
      <Link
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
              <button disabled={busy}>
                {t("Save feedback", "Сохранить комментарий")}
              </button>
            </form>
          ) : (
            <>
              <p>
                {sub.teacher_feedback
                  ? t("Teacher feedback", "Комментарий преподавателя") +
                    " · " +
                    sub.teacher_feedback.body
                  : t("Awaiting feedback", "Ожидает комментария")}
              </p>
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
          >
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
}: {
  journey: string;
  teacher: boolean;
  mode: Mode;
  items: HomeworkItem[];
  lessons: Lesson[];
}) {
  const t = translator(mode),
    { busy, message, run } = useMutation(t),
    request = useRef(""),
    formRef = useRef<HTMLFormElement>(null);
  return (
    <main className="reader">
      <Link href="/workspace">← {t("Course map", "Карта курса")}</Link>
      <h1>{t("Assignments and feedback", "Задания и комментарии")}</h1>
      {teacher && (
        <form
          className="panel settings"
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
            <select name="lesson" aria-label={t("Lesson", "Урок")}>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {t(l.en, l.ru)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Activity", "Упражнение")}
            <select name="step" aria-label={t("Activity", "Упражнение")}>
              {assignedSteps.map((s, i) => (
                <option key={s} value={s}>
                  {t(...(assignmentLabels[i] as [string, string]))}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Instructions for the learner", "Задание для ученика")}
            <textarea required maxLength={2000} name="prompt" />
          </label>
          <button disabled={busy} className="primary">
            {t("Assign activity", "Назначить упражнение")}
          </button>
          <p role="status">{message}</p>
        </form>
      )}
      {!items.length && <p>{t("No assignments yet.", "Заданий пока нет.")}</p>}
      {items.map((item) => (
        <Task
          key={item.id + (item.submissions?.response_id || "draft")}
          journey={journey}
          teacher={teacher}
          item={item}
          t={t}
          lesson={lessons.find((l) => l.id === item.lesson_id)!}
        />
      ))}
    </main>
  );
}
