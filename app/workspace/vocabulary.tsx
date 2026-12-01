"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AudioButton, type Triple } from "../activities";
import { translator, type Mode } from "../../lib/demo";
import { ratings, type Rating } from "../../lib/study";
import { changeWord, reviewTimezone } from "./study-actions";
type Saved = { lesson_id: string; term: string; due_at: string };
export function Vocabulary({
  journey,
  mode,
  catalogue,
  saved,
  selected,
  timezone,
  zones,
}: {
  zones: string[];
  timezone: string;
  journey: string;
  mode: Mode;
  catalogue: { id: string; en: string; ru: string; words: Triple[] }[];
  saved: Saved[];
  selected: string;
}) {
  const t = translator(mode),
    router = useRouter();
  const [unit, select] = useState(selected),
    [pending, start] = useTransition(),
    [error, report] = useState(false),
    [revealed, reveal] = useState(false);
  const [now, clock] = useState<number>(0);
  useEffect(() => {
    const tick = () => clock(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 15000);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
  }, []);
  const current = catalogue.find((l) => l.id === unit)!;
  const due = saved.filter((w) => Date.parse(w.due_at) <= now);
  const card = due[0],
    word =
      card &&
      catalogue
        .find((l) => l.id === card.lesson_id)
        ?.words.find((w) => w[1] === card.term);
  function change(
    id: string,
    term: string,
    action: "save" | "remove" | Rating,
    revision?: string
  ) {
    start(async () => {
      report(false);
      try {
        await changeWord(journey, id, term, action, revision);
        reveal(false);
        clock(Date.now());
        router.refresh();
      } catch {
        report(true);
      }
    });
  }
  return (
    <main className="reader">
      <Link href="/workspace">← {t("Course map", "Карта курса")}</Link>
      <h1>{t("My vocabulary", "Мой словарь")}</h1>
      <section className="panel">
        <h2>
          {t("Due for review", "Пора повторить")} · {due.length}
        </h2>
        {card && word ? (
          <>
            <p>
              {t(
                "Recall the translation, then rate how easily it came to mind.",
                "Вспомни перевод и оцени, насколько легко это получилось."
              )}
            </p>
            <button
              className="flash"
              onClick={() => reveal(!revealed)}
              aria-pressed={revealed}
            >
              <strong>{revealed ? word[2] : word[1]}</strong>
              <small>{t("Flip card", "Перевернуть")}</small>
            </button>
            <AudioButton phrase={word[1]} t={t} />
            {revealed && (
              <div className="row">
                {ratings.map((r, i) => (
                  <button
                    disabled={pending}
                    key={r}
                    onClick={() =>
                      change(card.lesson_id, card.term, r, card.due_at)
                    }
                  >
                    {t(
                      [
                        "Again · 10 min",
                        "Hard · 1 day",
                        "Good · 3 days",
                        "Easy · 7 days",
                      ][i],
                      [
                        "Ещё раз · 10 мин",
                        "Трудно · 1 день",
                        "Помню · 3 дня",
                        "Легко · 7 дней",
                      ][i]
                    )}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <p>
            {saved.length
              ? t("All caught up.", "Всё повторено.")
              : t(
                  "Save a word below to start reviewing.",
                  "Сохрани слово ниже, чтобы начать повторение."
                )}
          </p>
        )}
      </section>
      <details className="panel">
        <summary>
          {t("Saved words", "Сохранённые слова")} · {saved.length}
        </summary>
        <label>
          {t("Review time zone", "Часовой пояс повторений")}
          <select
            value={timezone}
            disabled={pending}
            onChange={(e) => {
              const zone = e.target.value;
              start(async () => {
                try {
                  await reviewTimezone(journey, zone);
                  report(false);
                  router.refresh();
                } catch {
                  report(true);
                }
              });
            }}
          >
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
        {saved.map((w) => (
          <div className="between" key={w.lesson_id + w.term}>
            <span>
              {w.term} ·{" "}
              <time dateTime={w.due_at}>
                {new Date(w.due_at).toLocaleString(
                  mode === "en" ? "en-GB" : "ru-RU",
                  { timeZone: timezone }
                )}{" "}
                {timezone}
              </time>
            </span>
            <button
              disabled={pending}
              onClick={() => change(w.lesson_id, w.term, "remove")}
            >
              {t("Remove", "Убрать")}
            </button>
          </div>
        ))}
      </details>
      <section className="panel settings">
        <label>
          {t("Lesson", "Урок")}
          <select value={unit} onChange={(e) => select(e.target.value)}>
            {catalogue.map((l) => (
              <option value={l.id} key={l.id}>
                {t(l.en, l.ru)}
              </option>
            ))}
          </select>
        </label>
        {current.words.map(([, en, ru]) => {
          const exists = saved.some(
            (w) => w.lesson_id === unit && w.term === en
          );
          return (
            <div key={en} className="between">
              <span>
                {en} · {ru}
              </span>
              <button
                disabled={pending}
                onClick={() => change(unit, en, exists ? "remove" : "save")}
              >
                {exists
                  ? t("Remove", "Убрать")
                  : t("Save word", "Сохранить слово")}
              </button>
            </div>
          );
        })}
      </section>
      {error && (
        <p role="alert">
          {t(
            "Could not save. Please retry.",
            "Не удалось сохранить. Попробуй ещё раз."
          )}
        </p>
      )}
    </main>
  );
}
