"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { translator, type Mode } from "../../../lib/demo";
import { Icon } from "../../icons";
import {
  loveKeys,
  loveMeta,
  loveQuiz,
  personalityItems,
  type LoveKey,
} from "../../../lib/insights";
import { saveLove, submitLoveQuiz, submitPersonality } from "./actions";
import { LoveList } from "./views";

const pick = (mode: Mode, p: readonly [string, string]) => (mode === "ru" ? p[1] : p[0]);

/** Reorder five items with buttons (works with a keyboard and on touch screens). */
export function RankList({ mode, order, onChange, label }: { mode: Mode; order: LoveKey[]; onChange: (o: LoveKey[]) => void; label: string }) {
  const t = translator(mode);
  const move = (i: number, d: number) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <ol className="rank-list" aria-label={label}>
      {order.map((key, i) => (
        <li key={key} className="love-row">
          <span className="love-rank">{i + 1}</span>
          <Icon name={loveMeta[key].icon} size={22} />
          <span className="love-text">
            <b>{pick(mode, loveMeta[key].name)}</b>
            <small>{pick(mode, loveMeta[key].blurb)}</small>
          </span>
          <span className="rank-buttons">
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move up", "Выше")}>
              <Icon name="chevron" size={18} className="flip" />
            </button>
            <button type="button" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={t("Move down", "Ниже")}>
              <Icon name="chevron" size={18} />
            </button>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function LoveFlow({
  mode,
  initial,
}: {
  mode: Mode;
  initial: { receive: LoveKey[] | null; give: LoveKey[] | null; note: string };
}) {
  const t = translator(mode);
  const router = useRouter();
  const quiz = loveQuiz();
  const [stage, setStage] = useState<"choose" | "quiz" | "edit">(initial.receive ? "edit" : "choose");
  const [method, setMethod] = useState<"quiz" | "ranked">(initial.receive ? "ranked" : "quiz");
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [receive, setReceive] = useState<LoveKey[]>(initial.receive ?? [...loveKeys]);
  const [give, setGive] = useState<LoveKey[]>(initial.give ?? [...loveKeys]);
  const [note, setNote] = useState(initial.note);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  function answer(side: 0 | 1) {
    const next = [...answers.slice(0, i), side];
    setAnswers(next);
    if (i + 1 < quiz.length) return setI(i + 1);
    start(async () => {
      try {
        setReceive(await submitLoveQuiz(next));
        setMethod("quiz");
        setStage("edit");
      } catch {
        setError(true);
      }
    });
  }
  useEffect(() => {
    if (stage !== "quiz") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "1") answer(0);
      if (e.key === "2") answer(1);
      if (e.key === "ArrowLeft" && i > 0) setI(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (stage === "choose")
    return (
      <section className="panel">
        <h2>{t("How would you like to do this?", "Как вам удобнее?")}</h2>
        <div className="choose-role">
          <button className="role-card" onClick={() => { setStage("quiz"); setI(0); setAnswers([]); }}>
            <Icon name="help" size={28} />
            <strong>{t("Take the quiz", "Пройти опрос")}</strong>
            <span>{t("20 quick either-or questions, about 3 minutes.", "20 коротких вопросов «или-или», около 3 минут.")}</span>
          </button>
          <button className="role-card" onClick={() => { setMethod("ranked"); setStage("edit"); }}>
            <Icon name="edit" size={28} />
            <strong>{t("Rank them myself", "Расставить самому")}</strong>
            <span>{t("You already know. Put the five in your own order.", "Вы уже знаете. Расставьте пять пунктов в своём порядке.")}</span>
          </button>
        </div>
      </section>
    );

  if (stage === "quiz") {
    const q = quiz[i];
    return (
      <section className="panel quiz-flow" aria-live="polite">
        <div className="scorebar">
          <span className="chip">{i + 1} / {quiz.length}</span>
          <span className="grow" />
          {i > 0 && <button className="pill" onClick={() => setI(i - 1)}>{t("Back", "Назад")}</button>}
        </div>
        <progress value={i} max={quiz.length} aria-hidden="true" />
        <h2>{t("Which would mean more to you?", "Что было бы вам приятнее?")}</h2>
        <div className="opt-grid">
          {([q.a, q.b] as const).map((side, n) => (
            <button key={side.key + n} className={"opt" + (answers[i] === n ? " right" : "")} disabled={pending} onClick={() => answer(n as 0 | 1)}>
              <kbd aria-hidden="true">{n + 1}</kbd> {pick(mode, side.text)}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="feedback try">{t("Something went wrong. Try again.", "Что-то пошло не так. Попробуйте ещё раз.")}</p>}
      </section>
    );
  }

  return (
    <form
      className="settings"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(false);
          try {
            await saveLove(receive, give, note, method);
            router.push("/workspace/insights");
          } catch {
            setError(true);
          }
        });
      }}
    >
      <section className="panel">
        <h2>{t("How I like to receive love", "Как я люблю получать любовь")}</h2>
        <p>{t("Most important first. Move them until the order feels right.", "Самое важное сверху. Меняйте порядок, пока он не станет верным.")}</p>
        <RankList mode={mode} order={receive} onChange={setReceive} label={t("How I like to receive love", "Как я люблю получать любовь")} />
      </section>
      <section className="panel">
        <h2>{t("How I tend to show love", "Как я обычно проявляю любовь")}</h2>
        <p>{t("Often different from the list above. Optional, but it helps your partner understand you.", "Часто отличается от списка выше. Необязательно, но помогает партнёру вас понять.")}</p>
        <RankList mode={mode} order={give} onChange={setGive} label={t("How I tend to show love", "Как я обычно проявляю любовь")} />
      </section>
      <section className="panel">
        <label>
          {t("A perfect gesture for me is… (optional)", "Идеальный знак внимания для меня… (по желанию)")}
          <textarea maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <p className="hint" style={{ textAlign: "left" }}>
          {t("Only you see this until you choose to share it.", "Это видите только вы, пока не решите поделиться.")}
        </p>
        <div className="row">
          <button className="primary" disabled={pending} aria-busy={pending}><Icon name="check" size={18} /> {t("Save", "Сохранить")}</button>
          <button type="button" onClick={() => router.push("/workspace/insights")}>{t("Cancel", "Отмена")}</button>
        </div>
        {error && <p role="alert" className="feedback try">{t("Could not save. Try again.", "Не удалось сохранить. Попробуйте ещё раз.")}</p>}
      </section>
      <LoveList mode={mode} order={receive} />
    </form>
  );
}

export function PersonalityFlow({ mode }: { mode: Mode }) {
  const t = translator(mode);
  const router = useRouter();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const total = personalityItems.length;
  const labels: [string, string][] = [
    ["Not me at all", "Совсем не про меня"],
    ["Not really me", "Скорее не про меня"],
    ["Neutral", "Не знаю"],
    ["Quite like me", "Скорее про меня"],
    ["Very much me", "Очень про меня"],
  ];
  function answer(value: number) {
    const next = [...answers.slice(0, i), value];
    setAnswers(next);
    if (i + 1 < total) return setI(i + 1);
    start(async () => {
      try {
        await submitPersonality(next);
        router.push("/workspace/insights");
      } catch {
        setError(true);
      }
    });
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= 5) answer(n);
      if (e.key === "ArrowLeft" && i > 0) setI(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <section className="panel quiz-flow" aria-live="polite">
      <div className="scorebar">
        <span className="chip">{i + 1} / {total}</span>
        <span className="grow" />
        {i > 0 && <button className="pill" onClick={() => setI(i - 1)}>{t("Back", "Назад")}</button>}
      </div>
      <progress value={i} max={total} aria-hidden="true" />
      <h2>{t("How well does this describe you?", "Насколько это про вас?")}</h2>
      <p className="quiz-statement">{pick(mode, personalityItems[i].text)}</p>
      <div className="scale" role="group" aria-label={t("Answers", "Ответы")}>
        {labels.map((l, n) => (
          <button key={n} className={"opt" + (answers[i] === n + 1 ? " right" : "")} disabled={pending} onClick={() => answer(n + 1)}>
            <kbd aria-hidden="true">{n + 1}</kbd> {pick(mode, l)}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="feedback try">{t("Something went wrong. Try again.", "Что-то пошло не так. Попробуйте ещё раз.")}</p>}
    </section>
  );
}
