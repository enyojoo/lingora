"use client";
import { useState } from "react";
import Link from "next/link";
import { translator, type Mode } from "../../lib/demo";
export function QuickPractice({
  mode,
  journey,
  lessons,
  daily,
}: {
  mode: Mode;
  journey: string;
  lessons: { id: string; en: string; ru: string }[];
  daily: { en: string; ru: string };
}) {
  const t = translator(mode),
    [lesson, select] = useState(lessons[0].id);
  const activities = [
    ["words", "Flashcards and memory match", "Карточки и поиск пар"],
    ["listening", "Listen and choose", "Послушай и выбери"],
    [
      "practice",
      "Sentence builder and missing words",
      "Собери фразу и заполни пропуски",
    ],
    ["dialogue", "Rehearse a role", "Репетиция диалога"],
    ["conversation", "Conversation cards", "Разговорные карточки"],
  ];
  return (
    <div className="homegrid">
      <details id="play" className="panel">
        <summary>
          {t("Play · Practice library", "Практика · Библиотека упражнений")}
        </summary>
        <label>
          {t("Choose a lesson", "Выбери урок")}
          <select value={lesson} onChange={(e) => select(e.target.value)}>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {t(l.en, l.ru)}
              </option>
            ))}
          </select>
        </label>
        {activities.map(([id, en, ru]) => (
          <Link
            className="lessonlink"
            key={id}
            href={"/workspace/" + journey + "/" + lesson + "?activity=" + id}
          >
            {t(en, ru)} →
          </Link>
        ))}
      </details>
      <details id="together" className="panel">
        <summary>
          {t("Together · Discover Each Other", "Вместе · Узнаём друг друга")}
        </summary>
        <p lang="en">{daily.en}</p>
        <p lang="ru">{daily.ru}</p>
        <Link className="lessonlink" href={"/workspace/" + journey + "/together"}>
          {t("Open Together", "Открыть «Вместе»")} →
        </Link>
        <Link
          className="lessonlink"
          href={"/workspace/" + journey + "/together/play?activity=choice"}
        >
          {t("This or that on this device", "То или это на этом устройстве")} →
        </Link>
        <Link className="lessonlink" href={"/workspace/" + journey + "/memories"}>
          {t("Memories", "Воспоминания")} →
        </Link>
      </details>
    </div>
  );
}
