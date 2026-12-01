"use client";
import { useEffect, useState } from "react";
import { translator, type Mode, type Translate } from "../../lib/demo";
import {
  lookup,
  needsGuess,
  type Activity,
  type Playable,
} from "../../lib/discover";
import type { TogetherView } from "../../lib/session-view";
import {
  finishSession,
  lockSession,
  moveSession,
  readSession,
  revealSession,
} from "./together-actions";

function AnswerForm({
  card,
  guessNeeded,
  busy,
  t,
  onLock,
}: {
  card: Playable;
  guessNeeded: boolean;
  busy: boolean;
  t: Translate;
  onLock: (answer: string, guess: string) => void;
}) {
  const [answer, setAnswer] = useState("");
  const [guess, setGuess] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const chosen = answer.trim();
        if (!chosen || (guessNeeded && !guess.trim())) return;
        onLock(chosen, guess.trim());
      }}
    >
      {card.choices ? (
        <div className="row">
          {card.choices.map(([en, ru]) => (
            <button
              type="button"
              key={en}
              aria-pressed={answer === en}
              onClick={() => setAnswer(en)}
            >
              {t(en, ru)}
            </button>
          ))}
        </div>
      ) : (
        <label>
          {t("Your answer", "Ваш ответ")}
          <textarea
            value={answer}
            maxLength={2000}
            onChange={(e) => setAnswer(e.target.value)}
          />
        </label>
      )}
      {guessNeeded && (
        <label>
          {t(
            "What you think your partner will answer",
            "Что, по-вашему, ответит партнёр"
          )}
          <textarea
            value={guess}
            maxLength={2000}
            required
            onChange={(e) => setGuess(e.target.value)}
          />
        </label>
      )}
      <p className="line">
        <span lang="en">{card.starterEn}</span>
        <span lang="ru">{card.starterRu}</span>
      </p>
      <button className="primary" disabled={busy} aria-busy={busy}>
        {t("Lock my answer", "Сохранить мой ответ")}
      </button>
    </form>
  );
}
export function LivePlay({
  journey,
  userId,
  initial,
  mode,
}: {
  journey: string;
  userId: string;
  initial: TogetherView;
  mode: Mode;
}) {
  const t = translator(mode);
  const [view, setView] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const cardId = view.cardIds[view.position];
  const card = cardId ? lookup(cardId) : null;
  const guessNeeded = needsGuess(view.activity as Activity);
  useEffect(() => {
    if (view.phase === "done") return;
    const label = translator(mode);
    let stop = false;
    const timer = setInterval(async () => {
      try {
        const next = await readSession(journey, view.id);
        if (!stop) setView(next);
      } catch {
        if (!stop)
          setMessage(
            label(
              "Reconnecting… your locked answer stays on the server.",
              "Соединяемся снова… сохранённый ответ остаётся на сервере."
            )
          );
      }
    }, 2000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [journey, mode, view.id, view.phase]);
  async function run(
    action: () => Promise<{ ok: boolean; view: TogetherView }>,
    failure: string
  ) {
    setBusy(true);
    setMessage("");
    try {
      const result = await action();
      setView(result.view);
      if (!result.ok)
        setMessage(
          t(
            "The other device moved first. This screen is up to date.",
            "Другое устройство успело раньше. Экран уже обновлён."
          )
        );
    } catch {
      setMessage(failure);
    } finally {
      setBusy(false);
    }
  }
  const mine = view.phase === "answering" ? view.mine : null;
  return (
    <section className="panel">
      <p>
        {t(
          "Each person answers on their own device. Answers stay hidden until both are locked and someone chooses to reveal them.",
          "Каждый отвечает на своём устройстве. Ответы скрыты, пока оба не сохранят их и кто-нибудь не решит открыть."
        )}
      </p>
      {view.phase === "done" ? (
        <h2>{t("Round complete", "Раунд завершён")}</h2>
      ) : (
        card && (
          <div className="prompt">
            <small>
              {card.level} · {view.position + 1} / {view.cardIds.length}
            </small>
            <h2 lang="en">{card.en}</h2>
            <p lang="ru">{card.ru}</p>
            {view.phase === "answering" && !mine && (
              <AnswerForm
                key={view.position}
                card={card}
                guessNeeded={guessNeeded}
                busy={busy}
                t={t}
                onLock={(chosen, predicted) =>
                  void run(
                    () =>
                      lockSession(
                        journey,
                        view.id,
                        view.revision,
                        chosen,
                        predicted
                      ),
                    t("Could not lock the answer.", "Не удалось сохранить ответ.")
                  )
                }
              />
            )}
            {mine && view.phase === "answering" && (
              <p>
                <small>{t("Your locked answer", "Ваш сохранённый ответ")}</small>
                <br />
                {mine.answer}
              </p>
            )}
            {view.phase === "revealed" &&
              (view.entries || []).map((entry) => (
                <p key={entry.userId}>
                  <small>
                    {entry.userId === userId
                      ? t("You", "Вы")
                      : t("Your partner", "Ваш партнёр")}
                  </small>
                  <br />
                  {entry.answer}
                  {entry.guess && (
                    <>
                      <br />
                      {t("Guess", "Догадка")}: {entry.guess}
                    </>
                  )}
                </p>
              ))}
          </div>
        )
      )}
      <p role="status">
        {message ||
          (view.phase === "answering" && view.partnerLocked
            ? t(
                "Your partner has locked an answer.",
                "Партнёр уже сохранил ответ."
              )
            : view.phase === "answering"
              ? t("Waiting for both answers.", "Ждём оба ответа.")
              : "")}
      </p>
      {view.phase !== "done" && (
        <div className="row">
          {view.phase === "answering" && (
            <button
              className="primary"
              disabled={busy || !view.mine || !view.partnerLocked}
              onClick={() =>
                void run(
                  () => revealSession(journey, view.id, view.revision),
                  t("Could not reveal yet.", "Пока нельзя открыть ответы.")
                )
              }
             aria-busy={busy}>
              {t("Reveal answers", "Открыть ответы")}
            </button>
          )}
          {view.phase === "revealed" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void run(
                  () => moveSession(journey, view.id, view.revision, false),
                  t("Could not open the next card.", "Не удалось открыть следующую карточку.")
                )
              }
             aria-busy={busy}>
              {t("Next card", "Следующая карточка")}
            </button>
          )}
          {view.phase === "answering" && (
            <button
              disabled={busy}
              onClick={() =>
                void run(
                  () => moveSession(journey, view.id, view.revision, true),
                  t("Could not skip this card.", "Не удалось пропустить карточку.")
                )
              }
            >
              {t("Skip this card", "Пропустить карточку")}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() =>
              void run(
                () => finishSession(journey, view.id, view.revision),
                t("Could not end the round.", "Не удалось закончить раунд.")
              )
            }
          >
            {t("End round", "Закончить раунд")}
          </button>
        </div>
      )}
    </section>
  );
}
