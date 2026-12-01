"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Icon, type IconName } from "../icons";
import { translator, type Mode } from "../../lib/demo";
import { gamePlayedToday, ruPlural, wordsStep, type TodayGame, type TodayWords } from "../../lib/today";
import { dueLabel } from "../../lib/homework-view";

const gameNames: Record<TodayGame, [string, string]> = {
  dash: ["Word Dash", "Угадай перевод"],
  find: ["Word Finder", "Найди слово"],
  listen: ["Listen and Pick", "Услышь и выбери"],
  build: ["Sentence Builder", "Собери фразу"],
  scramble: ["Letter Scramble", "Составь слово"],
};

const subscribe = (cb: () => void) => {
  window.addEventListener("lingora-game", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("lingora-game", cb);
    window.removeEventListener("storage", cb);
  };
};

export type TodayProps = {
  mode: Mode;
  journey: string;
  /** The learner's calendar day, so "today" means their day. */
  day: string;
  words: TodayWords;
  lesson: { done: boolean; title: [string, string] | null; href: string; started: boolean };
  game: { id: TodayGame; href: string };
  /** Tasks from the teacher still to do. Shown as an extra line, never counted in the day's plan. */
  homework?: { todo: number; overdue: number; nextDue: string | null; today: string; href: string };
};

type Step = { key: string; icon: IconName; done: boolean; title: string; note: string; href: string; cta: string };

/**
 * A short, finishable plan for the day: review what is due, do a lesson step, play one game.
 * It makes studying alone obvious without a teacher: nothing here needs anyone else.
 */
export function TodayCard({ mode, journey, day, words, lesson, game, homework }: TodayProps) {
  const t = translator(mode);
  const gameDone = useSyncExternalStore(
    subscribe,
    () => gamePlayedToday(journey, day),
    () => false
  );
  const step = wordsStep(words);
  const name = gameNames[game.id];
  const steps: Step[] = [
    step === "empty"
      ? { key: "words", icon: "layers", done: false, title: t("Save a few words", "Сохраните несколько слов"), note: t("Tap the heart on words you want to remember. They come back for review.", "Нажмите на сердечко у слов, которые хотите запомнить. Они вернутся на повторение."), href: "/workspace/" + journey + "/vocabulary", cta: t("My words", "Мои слова") }
      : step === "due"
        ? {
            key: "words",
            icon: "layers",
            done: false,
            title: t(`Review ${words.due} ${words.due === 1 ? "word" : "words"}`, `Повторите ${words.due} ${ruPlural(words.due, ["слово", "слова", "слов"])}`),
            note: words.missed > 0 ? t(`${words.missed} you missed while playing`, `Из них ошибок в играх: ${words.missed}`) : t("A few quiet minutes", "Несколько спокойных минут"),
            href: "/workspace/" + journey + "/vocabulary",
            cta: t("Review", "Повторить"),
          }
        : { key: "words", icon: "layers", done: true, title: t("Words reviewed", "Слова повторены"), note: t("Nothing is due right now", "Сейчас повторять нечего"), href: "/workspace/" + journey + "/vocabulary", cta: t("My words", "Мои слова") },
    {
      key: "lesson",
      icon: "book",
      done: lesson.done,
      title: lesson.done ? t("Lesson practised today", "Урок сегодня пройден") : lesson.started ? t("Continue your lesson", "Продолжите урок") : t("Begin your next lesson", "Начните следующий урок"),
      note: lesson.title ? t(...lesson.title) : "",
      href: lesson.href,
      cta: lesson.done ? t("Keep going", "Дальше") : lesson.started ? t("Continue", "Продолжить") : t("Begin", "Начать"),
    },
    {
      key: "game",
      icon: "play",
      done: gameDone,
      title: gameDone ? t("Played today", "Сегодня сыграно") : t("Play ", "Игра: ") + t(...name),
      note: gameDone ? t(...name) : t("Five minutes, no timer", "Пять минут, без таймера"),
      href: game.href,
      cta: gameDone ? t("Play again", "Ещё раз") : t("Play", "Играть"),
    },
  ];
  const finished = steps.filter((s) => s.done).length;
  // One clear next step: only it is green.
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="today" aria-labelledby="today-title">
      <div className="today-head">
        <h2 id="today-title">{t("Today", "Сегодня")}</h2>
        <span className="today-count">{t(`${finished} of ${steps.length} done`, `Готово: ${finished} из ${steps.length}`)}</span>
      </div>
      <div className="today-bar" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={finished} aria-label={t("Today's progress", "Прогресс за сегодня")}>
        <i style={{ width: (finished / steps.length) * 100 + "%" }} />
      </div>
      {finished === steps.length ? (
        <p className="today-all">
          <Icon name="party" size={22} /> {t("You are done for today. See you tomorrow.", "На сегодня всё. До завтра!")}
        </p>
      ) : null}
      <ol className="today-steps">
        {steps.map((s, i) => (
          <li key={s.key} className={s.done ? "done" : ""}>
            <span className="today-ico" aria-hidden="true">
              <Icon name={s.done ? "check" : s.icon} size={20} />
            </span>
            <span className="today-text">
              <b>{s.title}</b>
              {s.note && <small>{s.note}</small>}
            </span>
            <Link className={i === next ? "btn primary compact" : "btn compact"} href={s.href}>
              {s.cta}
            </Link>
          </li>
        ))}
        {homework && homework.todo > 0 && (
          <li className="extra">
            <span className="today-ico" aria-hidden="true">
              <Icon name="homework" size={20} />
            </span>
            <span className="today-text">
              <b>{t(`${homework.todo} ${homework.todo === 1 ? "task" : "tasks"} from your teacher`, `Заданий от преподавателя: ${homework.todo}`)}</b>
              {homework.nextDue && (
                <small className={dueLabel(homework.nextDue, homework.today, mode === "ru").late ? "late" : ""}>
                  {dueLabel(homework.nextDue, homework.today, mode === "ru").text}
                </small>
              )}
            </span>
            <Link className="btn compact" href={homework.href}>
              {t("Open", "Открыть")}
            </Link>
          </li>
        )}
      </ol>
    </section>
  );
}
