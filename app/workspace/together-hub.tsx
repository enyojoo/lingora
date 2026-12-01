"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { translator, type Mode } from "../../lib/demo";
import {
  activities,
  activityFor,
  categories,
  discover,
  shuffleDeck,
  type Playable,
} from "../../lib/discover";
import { openSession, togglePrompt } from "./together-actions";

export function TogetherHub({
  journey,
  saved,
  sessions,
  daily,
  mode,
}: {
  journey: string;
  saved: string[];
  sessions: { id: string; activity: string; position: number; cardIds: string[] }[];
  daily: Playable;
  mode: Mode;
}) {
  const router = useRouter();
  const t = translator(mode);
  const [category, setCategory] = useState("all");
  const [level, setLevel] = useState("all");
  const [kind, setKind] = useState("all");
  const [optional, setOptional] = useState(false);
  const [order, setOrder] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [savedIds, setSaved] = useState(saved);
  const [message, setMessage] = useState("");
  const cardGames = new Set([
    "discover",
    "choice",
    "rather",
    "prediction",
    "likely",
    "compliment",
  ]);
  const filtered = discover.cards.filter(
    (card) =>
      (optional || card.sensitivity === "everyday") &&
      (category === "all" || card.category === category) &&
      (level === "all" || card.level === level) &&
      (kind === "all" || card.kind === kind)
  );
  const ids = order?.filter((id) => filtered.some((card) => card.id === id)) ||
    filtered.map((card) => card.id);
  const card = filtered.find((item) => item.id === ids[index % Math.max(ids.length, 1)]);
  async function begin(activity: string, cardId?: string) {
    setMessage("");
    try {
      await openSession(journey, {
        activity,
        includeOptional: optional,
        cardId,
        category:
          !cardId && cardGames.has(activity) && category !== "all"
            ? category
            : undefined,
        level:
          !cardId && cardGames.has(activity) && level !== "all"
            ? level
            : undefined,
      });
    } catch (error) {
      const digest =
        typeof error === "object" && error && "digest" in error
          ? String((error as { digest?: string }).digest)
          : "";
      if (digest.startsWith("NEXT_REDIRECT")) throw error;
      setMessage(
        t(
          "Could not open a two-device round. Try again.",
          "Не удалось открыть раунд на двух устройствах. Попробуйте ещё раз."
        )
      );
    }
  }
  return (
    <>
      <p>
        {t(
          "120 bilingual cards, date missions, and monthly projects. Either person can skip. Deeper questions stay hidden until you opt in. Answers are for the conversation.",
          "120 двуязычных карточек, свидания и проекты месяца. Пропустить может любой. Более личные вопросы скрыты, пока вы сами их не включите. Ответы нужны для разговора."
        )}
      </p>
      <label>
        <input
          type="checkbox"
          checked={optional}
          onChange={(e) => {
            setOptional(e.target.checked);
            setIndex(0);
          }}
        />{" "}
        {t(
          "Include optional deeper questions",
          "Показать необязательные, более личные вопросы"
        )}
      </label>
      <section className="panel" id="daily">
        <h2>{t("Daily connection", "Связь дня")}</h2>
        <p>
          {t(
            "Both partners get the same card for this UTC date.",
            "У обоих партнёров одна и та же карточка на эту дату по UTC."
          )}
        </p>
        <div className="prompt">
          <h3 lang="en">{daily.en}</h3>
          <p lang="ru">{daily.ru}</p>
        </div>
        <div className="row">
          <Link
            href={
              "/workspace/" +
              journey +
              "/together/play?activity=" +
              activityFor(daily.kind) +
              "&card=" +
              daily.id
            }
          >
            {t("Answer on this device", "Ответить на этом устройстве")}
          </Link>
          <button onClick={() => void begin(activityFor(daily.kind), daily.id)}>
            {t("Answer on two devices", "Ответить на двух устройствах")}
          </button>
        </div>
      </section>
      <section className="panel">
        <h2>{t("Discover each other", "Узнаём друг друга")}</h2>
        <div className="settings">
          <label>
            {t("Category", "Тема")}
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setIndex(0);
                setOrder(null);
              }}
            >
              <option value="all">{t("All themes", "Все темы")}</option>
              {categories.map(([id, en, ru]) => (
                <option key={id} value={id}>
                  {t(en, ru)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Level", "Уровень")}
            <select
              value={level}
              onChange={(e) => {
                setLevel(e.target.value);
                setIndex(0);
                setOrder(null);
              }}
            >
              <option value="all">{t("All levels", "Все уровни")}</option>
              {["A0", "A1", "A2"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            {t("Type", "Тип")}
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setIndex(0);
                setOrder(null);
              }}
            >
              <option value="all">{t("All types", "Все типы")}</option>
              {activities.slice(0, 6).map(([id, , en, ru]) => (
                <option key={id} value={id === "discover" ? "open" : id}>
                  {t(en, ru)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p>
          {filtered.length} / {discover.cards.length}
        </p>
        {card ? (
          <div className="prompt">
            <small>
              {card.level}
              {card.sensitivity === "optional"
                ? " · " + t("Optional", "По желанию")
                : ""}
            </small>
            <h3 lang="en">{card.en}</h3>
            <p lang="ru">{card.ru}</p>
            <p className="line">
              <span lang="en">{card.starterEn}</span>
              <span lang="ru">{card.starterRu}</span>
            </p>
          </div>
        ) : (
          <p>{t("No cards in this filter.", "В этом фильтре нет карточек.")}</p>
        )}
        <div className="row">
          <button
            disabled={!ids.length}
            onClick={() => setIndex((index + 1) % ids.length)}
          >
            {t("Skip card", "Пропустить карточку")}
          </button>
          <button
            disabled={filtered.length < 2}
            onClick={() => {
              const next = shuffleDeck(
                filtered.map((item) => item.id),
                Math.random,
                card?.id
              );
              setOrder(next);
              setIndex(0);
            }}
          >
            {t("Shuffle", "Перемешать")}
          </button>
          {card && (
            <button
              aria-pressed={savedIds.includes(card.id)}
              onClick={async () => {
                const id = card.id;
                await togglePrompt(journey, id);
                setSaved((current) =>
                  current.includes(id)
                    ? current.filter((item) => item !== id)
                    : [...current, id]
                );
                router.refresh();
              }}
            >
              {savedIds.includes(card.id)
                ? t("Saved", "Сохранено")
                : t("Save card", "Сохранить карточку")}
            </button>
          )}
        </div>
      </section>
      <section className="panel">
        <h2>{t("Play together", "Играть вместе")}</h2>
        {activities.map(([id, , en, ru]) => (
          <div className="row" key={id}>
            <strong>{t(en, ru)}</strong>
            <Link href={"/workspace/" + journey + "/together/play?activity=" + id}>
              {t("This device", "Это устройство")}
            </Link>
            <button onClick={() => void begin(id)}>
              {t("Two devices", "Два устройства")}
            </button>
          </div>
        ))}
        {message && <p role="status">{message}</p>}
      </section>
      <section className="panel">
        <h2>{t("Monthly projects", "Проекты месяца")}</h2>
        {discover.projects.map((project) => (
          <article key={project.id}>
            <h3>
              {project.month}. {project.en}
            </h3>
            <p lang="ru">{project.ru}</p>
            <button onClick={() => void begin("project", project.id)}>
              {t("Write on two devices", "Писать на двух устройствах")}
            </button>
          </article>
        ))}
        <p>
          <Link href={"/workspace/" + journey + "/together/play?activity=project"}>
            {t("Same-device project round", "Проекты на одном устройстве")}
          </Link>
        </p>
      </section>
      <section className="panel">
        <h2>{t("Rejoin a round", "Вернуться в раунд")}</h2>
        {!sessions.length && (
          <p>{t("No open round.", "Нет открытого раунда.")}</p>
        )}
        {sessions.map((session) => (
          <Link
            key={session.id}
            className="lessonlink"
            href={"/workspace/" + journey + "/together/" + session.id}
          >
            {t(
              activities.find(([id]) => id === session.activity)?.[2] || "Round",
              activities.find(([id]) => id === session.activity)?.[3] || "Раунд"
            )}{" "}
            · {session.position + 1} / {session.cardIds.length}
          </Link>
        ))}
        <p>
          <Link href={"/workspace/" + journey + "/memories"}>
            {t("Private and shared memories", "Личные и общие воспоминания")} →
          </Link>
        </p>
      </section>
      {savedIds.length > 0 && (
        <section className="panel">
          <h2>{t("Saved cards", "Сохранённые карточки")}</h2>
          {discover.cards
            .filter((item) => savedIds.includes(item.id))
            .map((item) => (
              <p key={item.id}>
                <span lang="en">{item.en}</span>
                <br />
                <span lang="ru">{item.ru}</span>
              </p>
            ))}
        </section>
      )}
      <p className="kicker">
        {categories.map(([, en, ru]) => t(en, ru)).join(" · ")}
      </p>
    </>
  );
}
