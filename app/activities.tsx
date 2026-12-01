"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Translate } from "../lib/demo";
import { speak, stopSpeaking } from "../lib/speech";
import { Swap } from "./swap-label";
import { Icon } from "./icons";
export type Pair = [string, string];
export type Triple = [string, string, string];
export type Material = {
  words: Triple[];
  phrases: Pair[];
  dialog: Pair[];
  cards: Triple[];
  game: string;
  gameRu: string;
  home: string;
  homeRu: string;
};
type Common = { t: Translate };
export type Target = "en" | "ru";
const otherLang = (target: Target): Target => (target === "en" ? "ru" : "en");

export function AudioButton({
  phrase,
  t,
  language = "en",
}: Common & { phrase: string; language?: "en" | "ru" }) {
  const [slow, setSlow] = useState(false);
  const here = language + ":" + phrase;
  const [info, setInfo] = useState<{ key: string; state: "speaking" | "no-voice" | "unsupported" } | null>(null);
  // Anything playing stops when the phrase changes or the card goes away.
  useEffect(() => () => stopSpeaking(), [here]);
  const state = info?.key === here ? info.state : "idle";
  async function play() {
    if (state === "speaking") {
      stopSpeaking();
      return setInfo(null);
    }
    setInfo({ key: here, state: "speaking" });
    try {
      await speak(phrase, language, slow);
      setInfo(null);
    } catch (error) {
      setInfo({ key: here, state: String(error).includes("no voice") ? "no-voice" : "unsupported" });
    }
  }
  return (
    <div className="audio">
      <button onClick={play} aria-pressed={state === "speaking"} className="audio-play">
        {/* Both labels share one spot, so the button keeps its size and the Slow pill never moves. */}
        <Swap
          on={state === "speaking"}
          idle={<span className="audio-label"><Icon name="listen" size={18} /> {t("Listen", "Слушать")}</span>}
          active={<span className="audio-label"><Icon name="stop" size={18} /> {t("Stop", "Стоп")}</span>}
        />
      </button>
      <button
        type="button"
        className="pill"
        aria-pressed={slow}
        onClick={() => setSlow(!slow)}
        title={t("Slower speech", "Медленнее")}
      >
        {t("Slow", "Медленно")}
      </button>
      {(state === "no-voice" || state === "unsupported") && (
        <span role="status" className="audio-note">
          {state === "no-voice"
            ? language === "ru"
              ? t("No Russian voice on this device.", "На этом устройстве нет русского голоса.")
              : t("No English voice on this device.", "На этом устройстве нет английского голоса.")
            : t("Audio is not available in this browser.", "В этом браузере звук недоступен.")}{" "}
          <Link href="/workspace/profile#audio">{t("Audio settings", "Настройки звука")}</Link>
          {" · "}
          {phrase}
        </span>
      )}
    </div>
  );
}
const greetingExamples: Record<string, Pair> = {
  Hello: ["Hello, Alex!", "Привет, Алекс!"],
  "Good morning": ["Good morning, Sam.", "Доброе утро, Сэм."],
  "Good evening": ["Good evening, Alex.", "Добрый вечер, Алекс."],
  Goodbye: ["Goodbye, Sam!", "До свидания, Сэм!"],
  "Thank you": ["Thank you, Alex.", "Спасибо, Алекс."],
  Yes: ["Yes, I’m Sam.", "Да, я Сэм."],
  No: ["No, I’m Alex.", "Нет, я Алекс."],
  Name: ["My name is Sam.", "Меня зовут Сэм."],
};
export function Flashcards({
  words,
  t,
  target = "en",
}: Common & { words: Triple[]; target?: Target }) {
  const [index, setIndex] = useState(0);
  const [flip, setFlip] = useState(false);
  const [, english, russian] = words[index];
  const native = otherLang(target);
  return (
    <>
      <p>
        {t(
          "Say the word, then tap to check the translation.",
          "Произнеси слово и нажми на карточку, чтобы увидеть перевод."
        )}
      </p>
      <button
        className="flash"
        onClick={() => setFlip(!flip)}
        aria-pressed={flip}
      >
        <small>
          {index + 1} / {words.length}
        </small>
        <strong lang={flip ? native : target}>{flip ? russian : english}</strong>
        <small>{t("Flip card", "Перевернуть")} ↻</small>
      </button>
      {flip && target === "en" && greetingExamples[english] && (
        <p className="line">
          <span lang="en">{greetingExamples[english][0]}</span>
          <span lang="ru">{greetingExamples[english][1]}</span>
        </p>
      )}
      <div className="row">
        <AudioButton
          key={index}
          phrase={flip ? russian : english}
          language={flip ? native : target}
          t={t}
        />
        <button
          onClick={() => {
            setFlip(false);
            setIndex((index + 1) % words.length);
          }}
        >
          {t("Next card", "Другая карточка")} →
        </button>
      </div>
    </>
  );
}
export function Conversation({
  cards,
  t,
  startIndex = 0,
  level = "A0",
  target = "en",
}: Common & { cards: Triple[]; startIndex?: number; level?: string; target?: Target }) {
  const native = otherLang(target);
  const [index, setIndex] = useState(startIndex);
  const [hint, showHint] = useState(false);
  const [translation, translate] = useState(true);
  const [en, ru, starter] = cards[index];
  return (
    <>
      <p>
        {target === "ru"
          ? t(
              "Take turns. Use an invented answer, speak English, or skip any card.",
              "Отвечайте по очереди. Можно придумать ответ, говорить по-английски или пропустить карточку."
            )
          : t(
              "Take turns. Use an invented answer, speak Russian, or skip any card.",
              "Отвечайте по очереди. Можно придумать ответ, говорить по-русски или пропустить карточку."
            )}
      </p>
      <div className="prompt">
        <small>
          {level} · {index + 1} / {cards.length}
        </small>
        <h3 lang={target}>{en}</h3>
        {translation && <p lang={native}>{ru}</p>}
        {hint && <p lang={target}>{starter}</p>}
      </div>
      <div className="row">
        <button
          aria-pressed={translation}
          onClick={() => translate(!translation)}
        >
          {t("Translation", "Перевод")}
        </button>
        <button aria-pressed={hint} onClick={() => showHint(!hint)}>
          {t("Hint", "Подсказка")}
        </button>
        <button
          onClick={() => {
            setIndex((index + 1) % cards.length);
            showHint(false);
          }}
        >
          {t("Skip card", "Пропустить карточку")} →
        </button>
      </div>
    </>
  );
}
export function Listening({
  t,
  phrases,
  target = "en",
}: Common & { phrases: Pair[]; target?: Target }) {
  const [reveal, setReveal] = useState(false);
  const [answer, setAnswer] = useState("");
  const [index, setIndex] = useState(0);
  const pair = phrases[index];
  return (
    <>
      <p>
        {t(
          "Listen and choose the meaning. You can also read the phrase.",
          "Послушай и выбери перевод. Фразу также можно прочитать."
        )}
      </p>
      <AudioButton phrase={pair[0]} t={t} language={target} />
      <button onClick={() => setReveal(!reveal)} aria-expanded={reveal}>
        {t("Transcript", "Текст фразы")}
      </button>
      {reveal && <p lang={target}>{pair[0]}</p>}
      <div className="row">
        {[phrases[(index + 2) % phrases.length][1], pair[1]]
          .sort()
          .map((value) => (
            <button key={value} onClick={() => setAnswer(value)}>
              {value}
            </button>
          ))}
      </div>
      <p role="status">
        {answer &&
          (answer === pair[1]
            ? t("Correct!", "Верно!")
            : t(
                "Listen again and retry.",
                "Послушай ещё раз и попробуй снова."
              ))}
      </p>
      <button
        onClick={() => {
          setIndex((index + 1) % phrases.length);
          setReveal(false);
          setAnswer("");
        }}
      >
        {t("Next phrase", "Следующая фраза")} →
      </button>
    </>
  );
}
function Builder({ t }: Common) {
  const words = ["meet", "Nice", "you.", "to"];
  const [chosen, choose] = useState<string[]>([]);
  const result = chosen.join(" ");
  return (
    <>
      <p>
        {t(
          "Arrange the words to greet someone new. Select a word again to remove it.",
          "Собери фразу «Приятно познакомиться». Нажми на выбранное слово ещё раз, чтобы убрать его."
        )}
      </p>
      <div className="answer">
        {chosen.map((w) => (
          <button
            key={w}
            onClick={() => choose(chosen.filter((item) => item !== w))}
          >
            {w}
          </button>
        ))}
      </div>
      <div className="row">
        {words.map((w) => (
          <button
            key={w}
            disabled={chosen.includes(w)}
            onClick={() => choose([...chosen, w])}
          >
            {w}
          </button>
        ))}
      </div>
      <p role="status">
        {chosen.length === 4 &&
          (result === "Nice to meet you."
            ? t("Correct!", "Верно!")
            : t("Try starting with Nice.", "Попробуй начать со слова Nice."))}
      </p>
    </>
  );
}
function Recall({ t }: Common) {
  const prompts = [
    ["My ___ is …", "Меня зовут …", "name"],
    ["Nice to ___ you.", "Приятно познакомиться.", "meet"],
    ["Good ___!", "Доброе утро!", "morning"],
  ];
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [checked, setChecked] = useState(false);
  const [question, ru, solution] = prompts[index];
  const correct = answer.trim().toLowerCase() === solution;
  return (
    <details>
      <summary>
        {t("Recall a missing word", "Вспомни пропущенное слово")}
      </summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setChecked(true);
        }}
      >
        <label className="recall">
          <span lang="en">{question}</span>
          <span lang="ru">{ru}</span>
          <input
            value={answer}
            autoComplete="off"
            onChange={(e) => {
              setAnswer(e.target.value);
              setChecked(false);
            }}
          />
        </label>
        <div className="row">
          <button type="submit">{t("Check", "Проверить")}</button>
          <button
            type="button"
            onClick={() => {
              setIndex((index + 1) % prompts.length);
              setAnswer("");
              setChecked(false);
            }}
          >
            {t("Next example", "Другой пример")} →
          </button>
        </div>
        <p role="status">
          {checked &&
            (correct
              ? t("Correct!", "Верно!")
              : t(
                  "Try again. The word begins with ",
                  "Попробуй ещё раз. Первая буква: "
                ) + solution[0])}
        </p>
      </form>
    </details>
  );
}
export function Activity({
  stage,
  lesson,
  t,
}: Common & { stage: number; lesson: Material }) {
  const [translated, setTranslated] = useState(true);
  switch (stage) {
    case 0:
      return (
        <>
          <h3 lang="en">Hello, I’m Alex.</h3>
          <p lang="ru">Привет, я Алекс.</p>
          <AudioButton t={t} phrase="Hello, I’m Alex." />
          <p>
            {t(
              "Practise with any name. I’m is the short form of I am.",
              "Представься любым именем. I'm: это краткая форма I am."
            )}
          </p>
          <details>
            <summary>
              {t("New to Latin letters?", "Только знакомишься с латиницей?")}
            </summary>
            <p>
              {t(
                "Find H and h in Hello and hello. Say hello with a gentle breath.",
                "Найди H и h в словах Hello и hello. Произнеси hello с лёгким выдохом в начале."
              )}
            </p>
          </details>
        </>
      );
    case 1:
      return <Flashcards words={lesson.words} t={t} />;
    case 2:
      return <Listening phrases={lesson.phrases} t={t} />;
    case 3:
      return (
        <>
          <Builder t={t} />
          <Recall t={t} />
        </>
      );
    case 4:
      return (
        <>
          <p>
            {t(
              "Read the café dialogue, then swap roles.",
              "Прочитайте диалог в кафе и поменяйтесь ролями."
            )}
          </p>
          <button
            aria-pressed={translated}
            onClick={() => setTranslated(!translated)}
          >
            {t("Translation", "Перевод")}
          </button>
          {lesson.dialog.map(([a, b]) => (
            <p className="line" key={a}>
              <b lang="en">{a}</b>
              {translated && <span lang="ru">{b}</span>}
            </p>
          ))}
          <p>{t(lesson.game, lesson.gameRu)}</p>
        </>
      );
    case 5:
      return <Conversation cards={lesson.cards} t={t} />;
    default:
      return (
        <>
          <h3>
            {t(
              "What can you say from memory?",
              "Что ты можешь сказать по памяти?"
            )}
          </h3>
          <p>
            {t(
              "Try a greeting and introduce yourself. Reflect silently or skip.",
              "Поздоровайся и представься. Обдумай результат про себя или пропусти этот шаг."
            )}
          </p>
          <details>
            <summary>{t("Optional practice", "По желанию")}</summary>
            <p>{t(lesson.home, lesson.homeRu)}</p>
          </details>
        </>
      );
  }
}
