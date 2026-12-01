"use client";
import { useState } from "react";
import { translator, type Mode, type Translate } from "../../lib/demo";
import {
  activities,
  buildDeck,
  playable,
  type Activity,
  type Playable,
} from "../../lib/discover";
import {
  liftCover,
  lockLocal,
  nextLocal,
  presentation,
  skipLocal,
  startRound,
  stopLocal,
} from "../../lib/pass-play";
import { saveMemory } from "./together-actions";

function showChoice(card: Playable, value: string, t: Translate) {
  const match = card.choices?.find(([en]) => en === value);
  return match ? t(match[0], match[1]) : value;
}
export function SameDevice({
  activity,
  journey,
  cardId,
  deck,
  mode,
}: {
  activity: Activity;
  journey?: string;
  cardId?: string;
  /** A ready-made list of card ids (for example the cards that suit a lesson). */
  deck?: string[];
  mode: Mode;
}) {
  const t = translator(mode);
  const [optional, setOptional] = useState(false);
  const [cards, setCards] = useState<Playable[] | null>(null);
  const [empty, setEmpty] = useState(false);
  const meta = activities.find(([id]) => id === activity);
  function start() {
    const known = new Set(playable(activity).map((card) => card.id));
    const ids = deck?.filter((id) => known.has(id)).length
      ? deck.filter((id) => known.has(id))
      : buildDeck(activity, {
          includeOptional: optional,
          limit: cardId ? 1 : 8,
          only: cardId,
        });
    const next = ids.map(
      (id) => playable(activity).find((card) => card.id === id)!
    );
    setEmpty(!next.length);
    setCards(next.length ? next : null);
  }
  if (!cards)
    return (
      <section className="panel">
        <h1>{meta ? t(meta[2], meta[3]) : t("Together", "Вместе")}</h1>
        <p>
          {t(
            "This is a conversation on one device. The first answer stays hidden while you pass the phone or computer. Skip any card.",
            "Это разговор на одном устройстве. Первый ответ скрыт, пока вы передаёте телефон или компьютер. Любую карточку можно пропустить."
          )}
        </p>
        <label>
          <input
            type="checkbox"
            checked={optional}
            onChange={(e) => setOptional(e.target.checked)}
          />{" "}
          {t(
            "Include optional deeper questions",
            "Показать необязательные, более личные вопросы"
          )}
        </label>
        {empty && (
          <p role="status">
            {t(
              "No cards match. You can include optional questions or choose another activity.",
              "Нет подходящих карточек. Можно включить необязательные вопросы или выбрать другое занятие."
            )}
          </p>
        )}
        <div className="row">
          <button className="primary" onClick={start}>
            {t("Start this round", "Начать этот раунд")}
          </button>
        </div>
      </section>
    );
  return (
    <PassPlay
      cards={cards}
      t={t}
      guess={activity === "prediction" || activity === "truths" || activity === "mystery"}
      onSave={journey ? saveMemory.bind(null, journey) : undefined}
    />
  );
}
export function PassPlay({
  cards,
  t,
  guess,
  onSave,
}: {
  cards: Playable[];
  t: Translate;
  guess: boolean;
  onSave?: (form: FormData) => Promise<void>;
}) {
  const [round, setRound] = useState(() => startRound(cards.map((card) => card.id)));
  const [answer, setAnswer] = useState("");
  const [predicted, setGuess] = useState("");
  const [error, setError] = useState("");
  const view = presentation(round);
  const card =
    view.phase === "done" ? null : cards.find((item) => item.id === view.cardId);
  function resetInputs() {
    setAnswer("");
    setGuess("");
    setError("");
  }
  return (
    <section className="panel">
      <p>
        {t(
          "This is a conversation. Save only what you choose, and skip anything you do not want to answer.",
          "Это разговор. Сохраняйте только то, что выберете сами, и пропускайте всё, на что не хотите отвечать."
        )}
      </p>
      {view.phase === "done" ? (
        <>
          <h2>{t("Round complete", "Раунд завершён")}</h2>
          <button
            onClick={() => {
              setRound(startRound(cards.map((item) => item.id)));
              resetInputs();
            }}
          >
            {t("Play again", "Сыграть ещё раз")}
          </button>
        </>
      ) : view.phase === "cover" ? (
        <div className="passturn">
          <h2>{t("Pass this device", "Передайте устройство")}</h2>
          <p>
            {t(
              "The first answer stays hidden. Continue when the second person is ready.",
              "Первый ответ скрыт. Продолжайте, когда второй человек будет готов."
            )}
          </p>
          <button
            className="primary"
            onClick={() => {
              setRound(liftCover(round));
              resetInputs();
            }}
          >
            {t("I have the device now", "Устройство у меня")}
          </button>
        </div>
      ) : (
        card && (
          <div className="prompt">
            <small>
              {card.level} · {view.index + 1} / {view.total}
              {view.phase === "write"
                ? " · " +
                  (view.seat === "a"
                    ? t("First partner", "Первый партнёр")
                    : t("Second partner", "Второй партнёр"))
                : ""}
            </small>
            <h2 lang="en">{card.en}</h2>
            <p lang="ru">{card.ru}</p>
            {view.phase === "write" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if ((card.choices && !answer) || (!card.choices && !answer.trim())) {
                    setError(
                      t(
                        "Choose or write an answer before locking.",
                        "Выберите или напишите ответ, прежде чем сохранять его."
                      )
                    );
                    return;
                  }
                  if (guess && !predicted.trim()) {
                    setError(
                      t(
                        "Write your guess before locking.",
                        "Напишите догадку, прежде чем сохранять ответ."
                      )
                    );
                    return;
                  }
                  try {
                    setRound(lockLocal(round, view.seat, answer, predicted));
                    resetInputs();
                  } catch {
                    setError(
                      t(
                        "Write an answer before locking.",
                        "Напишите ответ, прежде чем сохранять его."
                      )
                    );
                  }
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
                {guess && (
                  <label>
                    {t(
                      "What you think your partner will answer",
                      "Что, по-вашему, ответит партнёр"
                    )}
                    <textarea
                      value={predicted}
                      maxLength={2000}
                      onChange={(e) => setGuess(e.target.value)}
                    />
                  </label>
                )}
                <p className="line">
                  <span lang="en">{card.starterEn}</span>
                  <span lang="ru">{card.starterRu}</span>
                </p>
                {error && <p role="status">{error}</p>}
                <button className="primary" type="submit">
                  {t("Lock my answer", "Сохранить мой ответ")}
                </button>
              </form>
            )}
            {view.phase === "reveal" && (
              <div>
                <h3>{t("Both answers", "Оба ответа")}</h3>
                {(["a", "b"] as const).map((seat) => (
                  <p key={seat}>
                    <small>
                      {seat === "a"
                        ? t("First partner", "Первый партнёр")
                        : t("Second partner", "Второй партнёр")}
                    </small>
                    <br />
                    {showChoice(card, view.answers[seat], t)}
                    {view.guesses[seat] && (
                      <>
                        <br />
                        <span>
                          {t("Guess", "Догадка")}: {view.guesses[seat]}
                        </span>
                      </>
                    )}
                  </p>
                ))}
                <button
                  className="primary"
                  onClick={() => {
                    setRound(nextLocal(round));
                    resetInputs();
                  }}
                >
                  {t("Next card", "Следующая карточка")}
                </button>
                {onSave && (
                  <form action={onSave}>
                    <label>
                      {t("Memory title", "Название воспоминания")}
                      <input name="title" maxLength={160} required defaultValue={card.en} />
                    </label>
                    <label>
                      {t(
                        "What you want to keep. Your partner’s answer is not copied.",
                        "Что вы хотите сохранить. Ответ партнёра сюда не копируется."
                      )}
                      <textarea name="body" maxLength={4000} />
                    </label>
                    <label>
                      <input type="checkbox" name="share" value="yes" />{" "}
                      {t(
                        "Share this memory with my partner",
                        "Поделиться этим воспоминанием с партнёром"
                      )}
                    </label>
                    <button type="submit">
                      {t("Save memory", "Сохранить воспоминание")}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )
      )}
      {view.phase !== "done" && view.phase !== "reveal" && (
        <div className="row">
          <button
            onClick={() => {
              setRound(skipLocal(round));
              resetInputs();
            }}
          >
            {t("Skip this card", "Пропустить карточку")}
          </button>
          <button
            onClick={() => {
              setRound(stopLocal(round));
              resetInputs();
            }}
          >
            {t("End round", "Закончить раунд")}
          </button>
        </div>
      )}
    </section>
  );
}
