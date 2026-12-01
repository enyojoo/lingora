"use client";
import { useState } from "react";
import Link from "next/link";
import { translator, type Mode } from "../../lib/demo";
import { Bilingual } from "../bilingual-text";
import { IconBadge, type IconName } from "../icons";
import { Select, lessonOptions } from "../select";

export function QuickPractice({
  mode,
  journey,
  lessons,
  initial,
}: {
  mode: Mode;
  journey: string;
  lessons: { id: string; en: string; ru: string }[];
  initial?: string;
}) {
  const t = translator(mode),
    [lesson, select] = useState(initial || lessons[0].id);
  const activities: readonly (readonly [string, IconName, string, string])[] = [
    ["warmup", "sun", "Warm-up and grammar tip", "Разминка и подсказка по грамматике"],
    ["words", "layers", "Flashcards and memory match", "Карточки и поиск пар"],
    ["listening", "headphones", "Listen and choose", "Послушай и выбери"],
    ["practice", "puzzle", "Sentence builder and missing words", "Собери фразу и заполни пропуски"],
    ["dialogue", "drama", "Rehearse a role", "Репетиция диалога"],
    ["conversation", "chat", "Conversation cards", "Разговорные карточки"],
  ];
  const current = lessons.find((l) => l.id === lesson) ?? lessons[0];
  const number = Number(lesson.slice(-3)) || 0;
  return (
    <section id="play" className="play" aria-labelledby="play-title">
      <div className="play-head">
        <div>
          <p className="kicker">{t("Practice library", "Библиотека упражнений")}</p>
          <h2 id="play-title">
            <Bilingual text={t("Play and practise", "Играем и повторяем")} mode={mode} />
          </h2>
        </div>
        <label>
          {t("Choose a lesson", "Выбери урок")}
          <Select
            label={t("Choose a lesson", "Выбери урок")}
            value={lesson}
            onChange={select}
            options={lessonOptions(lessons, t)}
          />
        </label>
      </div>
      <div className="lesson-context" aria-live="polite">
        <span className="lesson-no" aria-hidden="true">{number}</span>
        <div>
          <small>
            {t("Practising", "Практика")} · {t("Month", "Месяц")} {Math.ceil(number / 12)}
            {lesson === initial ? " · " + t("your next lesson", "твой следующий урок") : ""}
          </small>
          <strong>{t(current.en, current.ru)}</strong>
          <span>
            {t(
              "The six activities below use this lesson’s words and phrases.",
              "Шесть упражнений ниже используют слова и фразы этого урока."
            )}
          </span>
        </div>
      </div>
      <div className="tiles">
        {activities.map(([id, emoji, en, ru], i) => (
          <Link
            className={"tile" + (i % 3 === 1 ? " rose" : i % 3 === 2 ? " gold" : "")}
            key={id}
            href={"/workspace/" + journey + "/" + lesson + "?activity=" + id}
          >
            <IconBadge name={emoji} tone={i % 3 === 1 ? "rose" : i % 3 === 2 ? "gold" : "green"} />
            <strong>
              <Bilingual text={t(en, ru)} mode={mode} />
            </strong>
            <span className="chip tile-for">
              {t("Lesson", "Урок")} {number}
            </span>
          </Link>
        ))}
        <Link className="tile span-all" href={"/workspace/" + journey + "/games?lesson=" + lesson}>
          <IconBadge name="play" tone="rose" />
          <strong>{t("Play games for this lesson", "Играть в игры по этому уроку")}</strong>
          <span className="sub">
            {t(
              "Word Dash, Word Finder, Listen and Pick, Sentence Builder, Letter Scramble. Alone or taking turns.",
              "Угадай перевод, Найди слово, Услышь и выбери, Собери фразу, Составь слово. В одиночку или по очереди."
            )}
          </span>
        </Link>
      </div>
    </section>
  );
}
