"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icon } from "../icons";
import { Swap } from "../swap-label";
import { translator, type Mode } from "../../lib/demo";
import { isNewer, revealOutcome, type DuelState } from "../../lib/duel-state";
import { speak, stopSpeaking } from "../../lib/speech";
import { answerDuel, endDuel, nextDuel, openDuel, readDuel } from "./duel-actions";

/** The four server calls the game makes. Replaceable so the screen can be exercised without a server. */
export type DuelApi = {
  read: (journey: string, session: string) => Promise<DuelState>;
  answer: (journey: string, session: string, revision: number, choice: number) => Promise<DuelState>;
  next: (journey: string, session: string, revision: number) => Promise<DuelState>;
  end: (journey: string, session: string) => Promise<DuelState>;
};
const serverApi: DuelApi = { read: readDuel, answer: answerDuel, next: nextDuel, end: endDuel };

/**
 * A word game for two phones. Both people see the same question; each answers privately; when both have
 * answered it is revealed to both, and the team streak grows only if BOTH were right.
 */
export function DuelPlay({
  journey,
  initial,
  mode,
  lessonTitle,
  names,
  bestEver,
  api = serverApi,
}: {
  journey: string;
  initial: DuelState;
  mode: Mode;
  lessonTitle: [string, string];
  names: { me: string; partner: string };
  /** The best team streak this pair has ever had, before this round. */
  bestEver: number;
  api?: DuelApi;
}) {
  const t = translator(mode);
  const [d, setD] = useState<DuelState>(initial);
  const [problem, setProblem] = useState(false);
  const [starting, startNew] = useTransition();
  const busy = useRef(0);
  const seen = useRef(initial.id + ":" + initial.position);

  // Keep both phones in step: ask the server every few seconds, never going backwards.
  useEffect(() => {
    let live = true;
    async function refresh() {
      if (!live || document.hidden || busy.current > 0) return;
      try {
        const fresh = await api.read(journey, initial.id);
        if (live && busy.current === 0) setD((cur) => (isNewer(cur, fresh) ? fresh : cur));
      } catch {
        /* the next poll tries again */
      }
    }
    const timer = setInterval(refresh, 2500);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      stopSpeaking();
    };
  }, [journey, initial.id, api]);

  // The listening game plays each new word by itself.
  useEffect(() => {
    const here = d.id + ":" + d.position;
    if (d.game === "listen" && d.phase === "answering" && d.question?.hear && seen.current !== here + "!") {
      seen.current = here + "!";
      void speak(d.question.hear, d.target).catch(() => undefined);
    }
  }, [d.id, d.position, d.phase, d.game, d.question, d.target]);

  async function act(run: () => Promise<DuelState>) {
    busy.current += 1;
    setProblem(false);
    try {
      setD(await run());
    } catch {
      setProblem(true);
    } finally {
      busy.current -= 1;
    }
  }
  const pick = (n: number) => {
    if (d.phase !== "answering" || d.mine !== null) return;
    setD({ ...d, mine: n }); // shown at once; the server confirms
    void act(() => api.answer(journey, d.id, d.revision, n));
  };
  const next = () => void act(() => api.next(journey, d.id, d.revision));
  const finish = () => void act(() => api.end(journey, d.id));
  const again = () =>
    startNew(async () => {
      try {
        await openDuel(journey, d.lesson, d.game);
      } catch (error) {
        const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest?: string }).digest) : "";
        if (digest.startsWith("NEXT_REDIRECT")) throw error;
        setProblem(true);
      }
    });

  const back = (
    <Link className="btn" href={"/workspace/" + journey + "/games?lesson=" + d.lesson + "&game=" + d.game}>
      {t("Back to games", "К играм")}
    </Link>
  );

  if (d.phase === "done") {
    const best = Math.max(d.best, bestEver);
    return (
      <div className="quiz duel">
        <div className="quiz-end">
          <h3>{t("Round complete!", "Раунд завершён!")}</h3>
          <p className="big-score">
            {d.bothRight} / {d.total}
          </p>
          <p>
            {t(`You and ${names.partner} were both right ${d.bothRight} of ${d.total} times.`, `Вы с ${names.partner} ответили верно вместе ${d.bothRight} из ${d.total} раз.`)}
          </p>
          <p className="row">
            <span className="chip gold">
              <Icon name="sparkles" size={14} /> {t(`Best streak this round: ${d.best}`, `Лучшая серия в раунде: ${d.best}`)}
            </span>
            {best > d.best && <span className="chip">{t(`Your record together: ${best}`, `Ваш рекорд: ${best}`)}</span>}
            {best === d.best && d.best > 0 && d.best > bestEver && (
              <span className="chip rose">{t("New record together!", "Новый общий рекорд!")}</span>
            )}
          </p>
          <div className="row">
            <button className="primary" onClick={again} aria-busy={starting} disabled={starting}>
              {t("Play again", "Ещё раз")}
            </button>
            {back}
          </div>
          {problem && <p role="alert" className="feedback try">{t("Could not start a new round.", "Не удалось начать новый раунд.")}</p>}
        </div>
      </div>
    );
  }

  const q = d.question;
  if (!q) return <p role="alert">{t("This round is not available.", "Этот раунд недоступен.")}</p>;
  const revealed = d.phase === "revealed";
  const outcome = revealOutcome(d);
  const last = d.position + 1 >= d.total;
  return (
    <div className="quiz duel">
      <p className="kicker">
        <Icon name="together" size={14} /> {t(...lessonTitle)}
      </p>
      <div className="scorebar">
        <span className="chip">
          {d.position + 1} / {d.total}
        </span>
        {d.streak > 0 && (
          <span className="chip gold">
            <Icon name="sparkles" size={14} /> {d.streak} {t("together in a row", "вместе подряд")}
          </span>
        )}
        <span className="grow" />
        <span className="chip">{t("With", "С")} {names.partner}</span>
      </div>
      <div className="quiz-prompt" lang={q.promptLang}>
        {d.game === "listen" ? (
          <button className="primary big" onClick={() => q.hear && void speak(q.hear, d.target).catch(() => undefined)}>
            <Icon name="headphones" size={26} /> {t("Play word", "Послушать слово")}
          </button>
        ) : (
          <strong>{q.prompt}</strong>
        )}
        {d.game === "dash" && q.hear && (
          <button type="button" className="ghost" onClick={() => void speak(q.hear!, d.target).catch(() => undefined)}>
            <Icon name="play" size={16} /> {t("Hear it", "Послушать")}
          </button>
        )}
      </div>
      <div className="opt-grid" role="group" aria-label={t("Answers", "Ответы")}>
        {q.options.map((o, n) => {
          const mine = d.mine === n;
          const theirs = revealed && d.theirs === n;
          return (
            <button
              key={o + n}
              lang={q.optionLang}
              className={"opt" + (revealed ? (n === d.answer ? " right" : mine || theirs ? " wrong" : " dim") : mine ? " mine" : "")}
              onClick={() => pick(n)}
              disabled={d.mine !== null || revealed}
              aria-pressed={mine}
            >
              <kbd aria-hidden="true">{n + 1}</kbd> {o}
              {(mine || theirs) && revealed && (
                <span className="duel-tags">
                  {mine && <span className="duel-tag">{t("You", "Вы")}</span>}
                  {theirs && <span className="duel-tag">{names.partner}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="quiz-foot" role="status" aria-live="polite">
        {!revealed && d.mine !== null && (
          <p className="feedback">
            <Icon name="hourglass" size={18} /> {t(`Waiting for ${names.partner}…`, `Ждём ответ: ${names.partner}…`)}
          </p>
        )}
        {!revealed && d.mine === null && d.partnerLocked && (
          <p className="feedback good">
            <Icon name="heart" size={18} /> {t(`${names.partner} has answered. Your turn.`, `${names.partner} уже ответил(а). Теперь вы.`)}
          </p>
        )}
        {revealed && (
          <>
            <p className={"feedback " + (outcome === "both" ? "good" : "try")}>
              <Icon name={outcome === "both" ? "sparkles" : "idea"} size={18} />{" "}
              {outcome === "both"
                ? t(`Both right! ${d.reveal}`, `Оба верно! ${d.reveal}`)
                : outcome === "me"
                  ? t(`You got it, ${names.partner} picked another. ${d.reveal}`, `Вы ответили верно, ${names.partner} выбрал(а) другое. ${d.reveal}`)
                  : outcome === "them"
                    ? t(`${names.partner} got it. ${d.reveal}`, `${names.partner} ответил(а) верно. ${d.reveal}`)
                    : t(`Not this time. ${d.reveal}`, `В этот раз не вышло. ${d.reveal}`)}
            </p>
            <button className="primary" onClick={next}>
              <Swap on={last} idle={t("Next", "Дальше")} active={t("See results", "Результат")} /> <Icon name="next" size={18} />
            </button>
          </>
        )}
      </div>
      <p className="hint" style={{ textAlign: "left" }}>
        {t("Each answer stays hidden until you have both answered. The streak counts rounds where you are both right.", "Ответы скрыты, пока не ответите оба. Серия растёт, когда оба отвечают верно.")}{" "}
        <button type="button" className="ghost compact" onClick={finish}>
          {t("End round", "Закончить раунд")}
        </button>
      </p>
      {problem && <p role="alert" className="feedback try">{t("Something went wrong. Try again.", "Что-то пошло не так. Попробуйте ещё раз.")}</p>}
    </div>
  );
}
