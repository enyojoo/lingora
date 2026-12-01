"use client";
import { Select, lessonOptions } from "../select";
import { startTransition, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AudioButton, type Triple, type Target } from "../activities";
import { Icon } from "../icons";
import { translator, type Mode } from "../../lib/demo";
import { ratings, type Rating } from "../../lib/study";
import { changeWord, reviewTimezone } from "./study-actions";
import { Swap } from "../swap-label";
import { useInstant } from "./instant";
type Saved = { lesson_id: string; term: string; due_at: string };
export function Vocabulary({
  journey,
  mode,
  target = "en",
  catalogue,
  saved,
  selected,
  timezone,
  zones,
}: {
  zones: string[];
  target?: Target;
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
    [error, report] = useState(false),
    // Choices shown at once while they save: word kept/removed, cards just rated.
    [kept, keep] = useState<Record<string, boolean>>({}),
    [rated, rate] = useState<string[]>([]),
    [revealed, reveal] = useState(false);
  const zoneChoice = useInstant(timezone);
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
  const keyOf = (lesson: string, term: string) => lesson + "|" + term;
  const isSaved = (lesson: string, term: string) => keyOf(lesson, term) in kept ? kept[keyOf(lesson, term)] : saved.some((w) => w.lesson_id === lesson && w.term === term);
  const visible = saved.filter((w) => isSaved(w.lesson_id, w.term));
  const due = visible.filter((w) => Date.parse(w.due_at) <= now && !rated.includes(keyOf(w.lesson_id, w.term) + "|" + w.due_at));
  const card = due[0],
    word =
      card &&
      catalogue
        .find((l) => l.id === card.lesson_id)
        ?.words.find((w) => w[1] === card.term);
  async function change(
    id: string,
    term: string,
    action: "save" | "remove" | Rating,
    revision?: string
  ) {
    report(false);
    const key = keyOf(id, term);
    const isRating = action !== "save" && action !== "remove";
    // Shown at once: the heart flips, the removed word leaves, the rated card moves on.
    if (isRating) rate((r) => [...r, key + "|" + revision]);
    else keep((k) => ({ ...k, [key]: action === "save" }));
    reveal(false);
    try {
      await changeWord(journey, id, term, action, revision);
      startTransition(() => router.refresh());
    } catch {
      if (isRating) rate((r) => r.filter((x) => x !== key + "|" + revision));
      else keep((k) => Object.fromEntries(Object.entries(k).filter(([name]) => name !== key)));
      report(true);
    }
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
            <AudioButton phrase={word[1]} t={t} language={target} />
            {revealed && (
              <div className="row">
                {ratings.map((r, i) => (
                  <button
                    key={r}
                    onClick={() =>
                      void change(card.lesson_id, card.term, r, card.due_at)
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
          {t("Saved words", "Сохранённые слова")} · {visible.length}
        </summary>
        <label>
          {t("Review time zone", "Часовой пояс повторений")}
          <Select
            label={t("Review time zone", "Часовой пояс повторений")}
            value={zoneChoice.value}
            options={zones.map((z) => ({ value: z, label: z }))}
            onChange={async (zone) => {
              zoneChoice.choose(zone);
              try {
                await reviewTimezone(journey, zone);
                report(false);
                startTransition(() => router.refresh());
              } catch {
                zoneChoice.revert();
                report(true);
              }
            }}
          />
        </label>
        {visible.map((w) => (
          <div className="between" key={w.lesson_id + w.term}>
            <span>
              {w.term} ·{" "}
              <time dateTime={w.due_at}>
                {new Date(w.due_at).toLocaleString(
                  mode === "en" ? "en-GB" : "ru-RU",
                  { timeZone: zoneChoice.value }
                )}{" "}
                {zoneChoice.value}
              </time>
            </span>
            <button
              onClick={() => void change(w.lesson_id, w.term, "remove")}
            >
              {t("Remove", "Убрать")}
            </button>
          </div>
        ))}
      </details>
      <section className="panel settings">
        <label>
          {t("Lesson", "Урок")}
          <Select label={t("Lesson", "Урок")} value={unit} onChange={select} options={lessonOptions(catalogue, t)} />
        </label>
        {current.words.map(([, en, ru]) => {
          const exists = isSaved(unit, en);
          return (
            <div key={en} className={"word-row" + (exists ? " saved" : "")}>
              <div className="word-text">
                <strong lang={target}>{en}</strong>
                <span lang={target === "en" ? "ru" : "en"}>{ru}</span>
              </div>
              <button
                className="heart-btn"
                aria-pressed={exists}
                aria-label={exists ? t("Remove from my words", "Убрать из моих слов") : t("Save to my words", "Сохранить в мои слова")}
                onClick={() => void change(unit, en, exists ? "remove" : "save")}
              >
                <Icon name="heart" size={20} className={exists ? "filled" : ""} />
                <span><Swap on={exists} idle={t("Save", "Сохранить")} active={t("Saved", "Сохранено")} /></span>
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
