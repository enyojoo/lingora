"use client";
import Link from "next/link";
import { MemoryMatch, RolePlay } from "./games";
import { useState } from "react";
import {
  AudioButton,
  Conversation,
  Flashcards,
  Listening,
  type Pair,
} from "../activities";
import type { Unit } from "../../lib/course";
import type { Translate } from "../../lib/demo";
import { checkBlank } from "./actions";
import { noteMistake } from "./study-actions";
function Sentence({ phrase, t, target }: { phrase: Pair; t: Translate; target: "en" | "ru" }) {
  const tokens = phrase[0].split(/\s+/);
  const [picked, set] = useState<number[]>([]);
  const order = tokens.map((_, i) => i).reverse();
  return (
    <>
      <p>
        {target === "ru"
          ? t("Build the Russian sentence.", "Собери фразу на русском.")
          : t("Build the English sentence.", "Собери фразу на английском.")}{" "}
        <b lang={target === "ru" ? "en" : "ru"}>{phrase[1]}</b>
      </p>
      <div className="answer">
        {picked.map((i) => (
          <button key={i} onClick={() => set(picked.filter((n) => n !== i))}>
            {tokens[i]}
          </button>
        ))}
      </div>
      <div className="row">
        {order.map((i) => (
          <button
            key={i}
            disabled={picked.includes(i)}
            onClick={() => set([...picked, i])}
          >
            {tokens[i]}
          </button>
        ))}
      </div>
      <p role="status">
        {picked.length === tokens.length &&
          (picked.map((i) => tokens[i]).join(" ") === phrase[0]
            ? t("Correct!", "Верно!")
            : t("Try a different order.", "Попробуй другой порядок."))}
      </p>
    </>
  );
}
function Blanks({
  questions,
  t,
  journey,
  unit,
}: {
  questions: Pair[];
  t: Translate;
  journey: string;
  unit: string;
}) {
  const [index, setIndex] = useState(0),
    [answer, setAnswer] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="settings"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          setMessage(
            (await checkBlank(journey, unit, index, answer))
              ? t("Correct!", "Верно!")
              : t("Try again.", "Попробуй ещё раз.")
          );
        } catch {
          setMessage(
            t(
              "Could not check. Retry.",
              "Не удалось проверить. Попробуй ещё раз."
            )
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        {t("Fill the blank", "Заполни пропуск")} · {questions[index][0]}
        <span lang={unit.startsWith("en-ru-") ? "en" : "ru"}>{questions[index][1]}</span>
        <input
          required
          disabled={busy}
          value={answer}
          onChange={(e) => {
            setAnswer(e.target.value);
            setMessage("");
          }}
        />
      </label>
      <div className="row">
        <button disabled={busy} aria-busy={busy}>{t("Check", "Проверить")}</button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setIndex((index + 1) % questions.length);
            setAnswer("");
            setMessage("");
          }}
        >
          {t("Next example", "Другой пример")}
        </button>
      </div>
      <p role="status">{message}</p>
    </form>
  );
}
export function Practice({
  content,
  teacher,
  step,
  t,
  journey,
  unit,
}: {
  content: Unit;
  teacher: boolean;
  step: string;
  t: Translate;
  journey: string;
  unit: string;
}) {
  const [translated, show] = useState(true),
    [card, index] = useState(0),
    [reveal, flip] = useState(false);
  if (content.kind === "review") {
    switch (step) {
      case "mission":
        return (
          <>
            <h3>{t(content.goal[0], content.goal[1])}</h3>
            <p>
              {t(
                "Try without notes, then swap roles. Use any fictional details.",
                "Попробуйте без подсказок и поменяйтесь ролями. Можно всё придумать."
              )}
            </p>
          </>
        );
      case "retrieval":
        return (
          <>
            <p>
              {content.target === "ru"
                ? t("Say this in Russian, then check.", "Скажи по-русски и проверь себя.")
                : t("Say this in English, then check.", "Скажи по-английски и проверь себя.")}
            </p>
            <button className="flash" onClick={() => flip(!reveal)}>
              {content.cards[card][reveal ? 0 : 1]}
            </button>
            <button
              onClick={() => {
                index((card + 1) % content.cards.length);
                flip(false);
              }}
            >
              {t("Next card", "Следующая карточка")} →
            </button>
          </>
        );
      case "self-check":
        return (
          <>
            <p>
              {t(
                "Try these tasks aloud, alone or with your partner. Check each one you managed today. You can revisit or skip any task.",
                "Попробуй выполнить задания вслух самостоятельно или с партнёром. Отметь то, что получилось сегодня. Любое задание можно повторить или пропустить."
              )}
            </p>
            {content.selfCheck.map(([a, b]) => (
              <p key={a}>
                <label>
                  <input type="checkbox" /> {t(a, b)}
                </label>
              </p>
            ))}
            <details>
              <summary>{t("Course skills", "Навыки курса")}</summary>
              <ul>
                {content.skills.map(([a, b]) => (
                  <li key={a}>{t(a, b)}</li>
                ))}
              </ul>
            </details>
          </>
        );
      case "project":
        return <h3>{t(content.project[0], content.project[1])}</h3>;
      default:
        return (
          <ul>
            {content.reflection.map(([a, b]) => (
              <li key={a}>{t(a, b)}</li>
            ))}
          </ul>
        );
    }
  }
  const l = content.material;
  switch (step) {
    case "warmup":
      return (
        <>
          <h3 lang={content.target}>{l.phrases[0][0]}</h3>
          <p lang={content.target === "ru" ? "en" : "ru"}>{l.phrases[0][1]}</p>
          <AudioButton phrase={l.phrases[0][0]} t={t} language={content.target} />
          <p>{t(content.grammar[0], content.grammar[1])}</p>
          <p>
            {t(
              "Change one detail using a real or invented example.",
              "Измени одну деталь. Пример может быть настоящим или вымышленным."
            )}
          </p>
          {unit === "en-ru-001" && (
            <details>
              <summary>{t("New to Cyrillic?", "Знакомишься с кириллицей?")}</summary>
              <p>
                {t(
                  "Find П and р in Привет. The Russian р is a quick tap of the tongue, not the English r. Say pree-VYET slowly.",
                  "Найди П и р в слове «Привет». Русское «р» - быстрый удар языка. Произнеси при-ВЕТ медленно."
                )}
              </p>
            </details>
          )}
          {unit === "ru-en-001" && (
            <details>
              <summary>
                {t("New to Latin letters?", "Знакомишься с латиницей?")}
              </summary>
              <p>
                {t(
                  "Find H and h in Hello and hello. Begin with a gentle breath.",
                  "Найди H и h в Hello и hello. Начни слово с лёгкого выдоха."
                )}
              </p>
            </details>
          )}
        </>
      );
    case "words":
      return (
        <>
          <Flashcards t={t} target={content.target} words={l.words.slice(0, 8)} />
          {!teacher && (
            <Link href={"/workspace/" + journey + "/vocabulary?lesson=" + unit}>
              {t("Save and review these words", "Сохранить и повторить слова")}{" "}
              →
            </Link>
          )}
          <MemoryMatch
            words={l.words}
            t={t}
            target={content.target}
            onMiss={teacher ? undefined : (term) => void noteMistake(journey, unit, term).catch(() => undefined)}
          />
          {l.words.length > 8 && (
            <details>
              <summary>{t("Stretch words", "Дополнительные слова")}</summary>
              {l.words.slice(8).map(([, a, b]) => (
                <p key={a}>
                  {a} · {b}
                </p>
              ))}
            </details>
          )}
          {content.supplement.length > 0 && (
            <details>
              <summary>
                {unit.endsWith("-004")
                  ? t("Numbers", "Числа")
                  : unit.endsWith("-010")
                  ? t("Colours", "Цвета")
                  : t("Daily traditions", "Повседневные традиции")}
              </summary>
              {content.supplement.map(([a, b]) => (
                <p className="line" key={a}>
                  <b>{a}</b>
                  <span>{b}</span>
                </p>
              ))}
            </details>
          )}
          <details>
            <summary>{t("Examples", "Примеры")}</summary>
            {l.phrases.map(([a, b]) => (
              <p key={a}>
                {a} · {b}
              </p>
            ))}
          </details>
        </>
      );
    case "listening":
      return <Listening phrases={l.phrases} t={t} target={content.target} />;
    case "practice":
      return (
        <>
          <Sentence
            phrase={
              l.phrases.find(
                ([en]) =>
                  en.split(" ").length >= 3 &&
                  !en.includes("…") &&
                  !en.includes("/")
              ) || l.phrases[0]
            }
            t={t}
            target={content.target}
          />
          <Blanks
            questions={content.questions}
            t={t}
            journey={journey}
            unit={unit}
          />
        </>
      );
    case "dialogue":
      return (
        <>
          <p>
            {t(
              "Read together, then swap roles.",
              "Читайте по ролям, затем поменяйтесь."
            )}
          </p>
          <button aria-pressed={translated} onClick={() => show(!translated)}>
            {t("Translation", "Перевод")}
          </button>
          {l.dialog.map(([a, b], i) => (
            <p className="line" key={i}>
              <b lang={content.target}>{a}</b>
              {translated && <span lang={content.target === "ru" ? "en" : "ru"}>{b}</span>}
            </p>
          ))}
          <RolePlay lines={l.dialog} t={t} scene={content.scene} target={content.target} />
          <h3>{t("Speaking mission", "Разговорное задание")}</h3>
          <p>{t(l.game, l.gameRu)}</p>
        </>
      );
    case "conversation":
      return <Conversation cards={l.cards} level={content.level} t={t} target={content.target} />;
    default:
      return (
        <>
          <p>
            {t(
              "Which phrase would you like to use again? Reflect privately or skip.",
              "Какую фразу хочется использовать снова? Можно подумать про себя или пропустить."
            )}
          </p>
          <details>
            <summary>{t("Optional practice", "По желанию")}</summary>
            <p>{t(l.home, l.homeRu)}</p>
          </details>
        </>
      );
  }
}
