"use client";
import { useEffect, useState } from "react";
import {nextUnit as nextInSequence,guidedPath} from "../../lib/course-sequence";
import Link from "next/link";
import { lessonSteps, reviewSteps } from "../../lib/activities";
import { stages, translator, type Mode } from "../../lib/demo";
import type { Unit } from "../../lib/course";
import { Practice } from "./practice";
import { saveStep, writeNote } from "./actions";

type Progress = {
  revision: number;
  activity_id: string;
  completed_at: string | null;
};
type Intent = { activity: string; finish: boolean };
const reviewLabels = [
  ["Speaking mission", "Разговорное задание"],
  ["Recall", "Повторение"],
  ["Self-check", "Самопроверка"],
  ["Shared project", "Совместный проект"],
  ["Reflection", "Итоги"],
] as const;
export function Player({
  journey,
  unit,
  content,
  mode,
  teacher,
  owner,
  initial,
  initialNote,
  reversed = false,
}: {
  journey: string;
  unit: string;
  content: Unit;
  mode: Mode;
  teacher: boolean;
  owner: string;
  initial: Progress;
  initialNote: string;
  reversed?: boolean;
}) {
  const t = translator(mode);
  const steps: readonly string[] =
    content.kind === "review" ? reviewSteps : lessonSteps;
  const labels = content.kind === "review" ? reviewLabels : stages;
  const [saved, update] = useState(initial),
    [activity, show] = useState(initial.activity_id),
    [status, setStatus] = useState<
      "idle" | "saving" | "saved" | "error" | "conflict"
    >("idle");
  const [pending, remember] = useState<Intent | null>(null);
  const [finished, finishView] = useState(false);
  const [draft, edit] = useState(initialNote),
    [noteStatus, noteState] = useState<"idle" | "saving" | "saved" | "error">(
      "idle"
    );
  const nextUnit=nextInSequence(unit,reversed);
  const index = Math.max(0, steps.indexOf(activity));
  async function move(intent: Intent) {
    if (teacher) {
      show(intent.activity);
      finishView(intent.finish);
      return;
    }
    remember(intent);
    setStatus("saving");
    try {
      const result = await saveStep(
        journey,
        unit,
        intent.activity,
        saved.revision,
        intent.finish
      );
      update(result.progress);
      if (!result.saved) {
        setStatus("conflict");
        return;
      }
      show(result.progress.activity_id);
      finishView(intent.finish);
      setStatus("saved");
      remember(null);
    } catch {
      setStatus("error");
    }
  }
  useEffect(() => {
    if (status !== "error" || !pending) return;
    const retry = () => {
      void move(pending);
    };
    window.addEventListener("online", retry, { once: true });
    return () => window.removeEventListener("online", retry);
    // The retry must use the revision associated with this failed save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, pending, saved.revision]);
  async function note(body: string) {
    noteState("saving");
    try {
      await writeNote(journey, unit, body, owner);
      edit(body);
      noteState("saved");
    } catch {
      noteState("error");
    }
  }
  const blocked = ["saving", "error", "conflict"].includes(status);
  return (
    <>
      <progress max={steps.length} value={index + 1} />
      {content.kind === "review" && saved.completed_at && (
        <Link href={"/workspace/" + journey + "/" + unit + "/certificate"}>
          {t("View certificate", "Посмотреть сертификат")} →
        </Link>
      )}
      {finished ? (
        <section className="panel">
          <h2>
            {teacher
              ? t("Preview complete", "Просмотр завершён")
              : t("Completed", "Завершено")}
          </h2>
          {nextUnit&&<Link className="primary" href={guidedPath(journey,nextUnit)}>{t("Next unit","Следующее занятие")} →</Link>}
          <Link href="/workspace">
            {t("Return to course", "Вернуться к курсу")} →
          </Link>
          <button onClick={() => move({ activity: steps[0], finish: false })}>
            {t("Review", "Повторить")}
          </button>
        </section>
      ) : (
        <>
          <div className="panel">
            <small>
              {index + 1} / {steps.length}
            </small>
            <h2>{t(...(labels[index] as [string, string]))}</h2>
            <Practice
              teacher={teacher}
              key={activity}
              content={content}
              step={activity}
              journey={journey}
              unit={unit}
              t={t}
            />
          </div>
          <div className="between">
            <button
              disabled={!index || blocked}
              onClick={() =>
                move({ activity: steps[index - 1], finish: false })
              }
            >
              {t("Back", "Назад")}
            </button>
            <button
              className="primary"
              disabled={blocked}
              onClick={() =>
                move({
                  activity: steps[Math.min(index + 1, steps.length - 1)],
                  finish: index === steps.length - 1,
                })
              }
            >
              {index === steps.length - 1
                ? t("Finish", "Завершить")
                : t("Continue", "Дальше")}{" "}
              →
            </button>
          </div>
        </>
      )}
      <div aria-live="polite">
        {status === "saving" && t("Saving…", "Сохраняем…")}
        {status === "saved" && t("Saved", "Сохранено")}
        {status === "error" && pending && (
          <>
            <p>
              {t(
                "Save failed. Your choice is still here.",
                "Не удалось сохранить. Твой выбор остался здесь."
              )}
            </p>
            <button onClick={() => move(pending)}>
              {t("Retry", "Повторить сохранение")}
            </button>
          </>
        )}
        {status === "conflict" && pending && (
          <>
            <p>
              {t(
                "Another device saved a different position.",
                "На другом устройстве сохранён другой шаг."
              )}
            </p>
            <button
              onClick={() => {
                show(saved.activity_id);
                setStatus("saved");
                remember(null);
              }}
            >
              {t("Use saved position", "Открыть сохранённый шаг")}
            </button>
            <button onClick={() => move(pending)}>
              {t("Keep my choice", "Сохранить мой выбор")}
            </button>
          </>
        )}
      </div>
      <details className="panel" id="note">
        <summary>{t("My private reflection", "Моя личная заметка")}</summary>
        <p>
          {t(
            "Only you can read this optional note.",
            "Эту необязательную заметку видишь только ты."
          )}
        </p>
        <label htmlFor="reflection">
          {t("Private note", "Личная заметка")}
        </label>
        <textarea
          id="reflection"
          maxLength={8000}
          value={draft}
          disabled={noteStatus === "saving"}
          onChange={(e) => {
            edit(e.target.value);
            noteState("idle");
          }}
        />
        <div className="row">
          <button
            disabled={noteStatus === "saving"}
            onClick={() => note(draft)}
          >
            {t("Save note", "Сохранить заметку")}
          </button>
          <button disabled={noteStatus === "saving"} onClick={() => note("")}>
            {t("Delete note", "Удалить заметку")}
          </button>
        </div>
        <p role="status">
          {noteStatus === "saved"
            ? t("Saved", "Сохранено")
            : noteStatus === "error"
            ? t(
                "Could not save. Please retry.",
                "Не удалось сохранить. Попробуй ещё раз."
              )
            : noteStatus === "saving"
            ? t("Saving…", "Сохраняем…")
            : ""}
        </p>
      </details>
    </>
  );
}
