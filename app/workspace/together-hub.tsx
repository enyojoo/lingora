"use client";
import { startTransition, useState } from "react";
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
import { Bilingual } from "../bilingual-text";
import { Icon, IconBadge, type IconName } from "../icons";
import { DailyArt } from "../art";
import { openSession, togglePrompt } from "./together-actions";
import { Swap } from "../swap-label";
import { Select, lessonOptions } from "../select";

export function TogetherHub({
  journey,
  saved,
  sessions,
  daily,
  mode,
  lessons,
  lesson: initialLesson,
}: {
  journey: string;
  saved: string[];
  sessions: { id: string; activity: string; position: number; cardIds: string[] }[];
  daily: Playable;
  mode: Mode;
  lessons: { id: string; en: string; ru: string }[];
  /** The lesson being studied: conversation cards follow it by default. */
  lesson: string;
}) {
  const router = useRouter();
  const t = translator(mode);
  const [category, setCategory] = useState("all");
  const [level, setLevel] = useState("all");
  const [optional, setOptional] = useState(false);
  const [order, setOrder] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [savedIds, setSaved] = useState(saved);
  const [message, setMessage] = useState("");
  const [lesson, setLesson] = useState(initialLesson);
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
      (level === "all" || card.level === level)
  );
  const ids = order?.filter((id) => filtered.some((card) => card.id === id)) ||
    filtered.map((card) => card.id);
  const card = filtered.find((item) => item.id === ids[index % Math.max(ids.length, 1)]);
  async function begin(activity: string, cardId?: string, forLesson?: string) {
    setMessage("");
    try {
      await openSession(journey, {
        activity,
        includeOptional: optional,
        cardId,
        lesson: forLesson,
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
  const B = (en: string, ru: string) => <Bilingual text={t(en, ru)} mode={mode} />;
  const gameIcon: Record<string, IconName> = {
    discover: "chat", choice: "scale", rather: "help", prediction: "eye", likely: "users",
    compliment: "flower", date: "heart", mystery: "gift", project: "project", story: "book", truths: "search",
  };
  const reset = () => {
    setIndex(0);
    setOrder(null);
  };
  const dailyHref =
    "/workspace/" + journey + "/together/play?activity=" + activityFor(daily.kind) + "&card=" + daily.id;
  const playBase = "/workspace/" + journey + "/together/play?activity=";
  return (
    <div className="together">
      <section className="daily" id="daily" aria-label={t("Daily connection", "Связь дня")}>
        <div>
          <p className="kicker"><Icon name="heart" size={14} /> {t("Today’s question for two", "Вопрос дня для двоих")}</p>
          <h2 lang="en">{daily.en}</h2>
          <p lang="ru">{daily.ru}</p>
        </div>
        <DailyArt />
        <div className="actions">
          <Link className="primary rose" href={dailyHref}>
            {t("Answer on this device", "Ответить на этом устройстве")} →
          </Link>
          <button onClick={() => void begin(activityFor(daily.kind), daily.id)}>
            {t("Answer on two devices", "Ответить на двух устройствах")}
          </button>
        </div>
      </section>

      <section className="panel lesson-talk" aria-labelledby="lesson-talk-title">
        <h2 id="lesson-talk-title">{B("Talk about your lesson", "Поговорите об уроке")}</h2>
        <p>
          {t(
            "Conversation questions that use words from the lesson, so you practise what you are learning while you get to know each other.",
            "Вопросы для разговора со словами из урока: вы практикуете выученное и узнаёте друг друга."
          )}
        </p>
        <label>
          {t("Lesson", "Урок")}
          <Select
            label={t("Lesson", "Урок")}
            value={lesson}
            onChange={setLesson}
            options={lessonOptions(lessons, t)}
          />
        </label>
        <div className="row">
          <Link className="btn primary" href={playBase + "discover&lesson=" + lesson}>
            {t("This device", "Это устройство")} →
          </Link>
          <button onClick={() => void begin("discover", undefined, lesson)}>
            {t("Two devices", "Два устройства")}
          </button>
        </div>
      </section>

      <section className="deck" aria-labelledby="deck-title">
        <div className="section-title">
          <h2 id="deck-title">{B("Card deck", "Колода карточек")}</h2>
          <small>
            {filtered.length} / {discover.cards.length}
          </small>
        </div>
        <div className="pills" role="group" aria-label={t("Theme", "Тема")}>
          <button className="pill" aria-pressed={category === "all"} onClick={() => { setCategory("all"); reset(); }}>
            {t("All", "Все")}
          </button>
          {categories.map(([id, en, ru]) => (
            <button
              key={id}
              className="pill"
              aria-pressed={category === id}
              onClick={() => { setCategory(id); reset(); }}
            >
              {t(en, ru)}
            </button>
          ))}
        </div>
        <div className="deck-filters">
          <div className="pills" role="group" aria-label={t("Level", "Уровень")}>
            {["all", "A0", "A1", "A2"].map((item) => (
              <button
                key={item}
                className="pill"
                aria-pressed={level === item}
                onClick={() => { setLevel(item); reset(); }}
              >
                {item === "all" ? t("Any level", "Любой уровень") : item}
              </button>
            ))}
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={optional}
              onChange={(e) => { setOptional(e.target.checked); setIndex(0); }}
            />{" "}
            {t("Include deeper questions", "Более личные вопросы")}
          </label>
        </div>
        {card ? (
          <article className="deck-card" key={card.id}>
            <div className="between">
              <span className="chip">{card.level}</span>
              {card.sensitivity === "optional" && (
                <span className="chip rose">{t("Optional", "По желанию")}</span>
              )}
            </div>
            <h3 lang="en">{card.en}</h3>
            <p className="ru" lang="ru">{card.ru}</p>
            <p className="line">
              <span lang="en">{card.starterEn}</span>
              <span lang="ru">{card.starterRu}</span>
            </p>
          </article>
        ) : (
          <p className="prompt">{t("No cards in this filter.", "В этом фильтре нет карточек.")}</p>
        )}
        <div className="row deck-actions">
          <button disabled={!ids.length} onClick={() => setIndex((index + 1) % ids.length)}>
            <Icon name="skip" size={18} /> {t("Skip", "Пропустить")}
          </button>
          <button
            disabled={filtered.length < 2}
            onClick={() => {
              setOrder(shuffleDeck(filtered.map((item) => item.id), Math.random, card?.id));
              setIndex(0);
            }}
          >
            <Icon name="shuffle" size={18} /> {t("Shuffle", "Перемешать")}
          </button>
          {card && (
            <button
              aria-pressed={savedIds.includes(card.id)}
              onClick={async () => {
                const id = card.id;
                const flip = (current: string[]) =>
                  current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
                // The heart flips at once; saved in the background, and undone only if that fails.
                setSaved(flip);
                try {
                  await togglePrompt(journey, id);
                  startTransition(() => router.refresh());
                } catch {
                  setSaved(flip);
                }
              }}
            >
              <Icon name="heart" size={18} className={savedIds.includes(card.id) ? "filled" : ""} /> <Swap on={savedIds.includes(card.id)} idle={t("Save", "Сохранить")} active={t("Saved", "Сохранено")} />
            </button>
          )}
        </div>
        <p className="hint">
          {t(
            "Either of you can skip. Deeper questions stay hidden until you choose them. No scores.",
            "Пропустить может любой. Личные вопросы скрыты, пока вы сами их не включите. Без баллов."
          )}
        </p>
      </section>

      <section aria-labelledby="games-title">
        <div className="section-title">
          <h2 id="games-title">{B("Play together", "Играть вместе")}</h2>
        </div>
        <div className="game-grid">
          {activities.map(([id, , en, ru], i) => (
            <div className={"game" + (i % 3 === 1 ? " rose" : i % 3 === 2 ? " gold" : "")} key={id}>
              <IconBadge name={gameIcon[id] || "play"} tone={i % 3 === 1 ? "rose" : i % 3 === 2 ? "gold" : "green"} />
              <strong>{B(en, ru)}</strong>
              <div className="game-actions">
                <Link className="btn" href={playBase + id}>
                  {t("This device", "Это устройство")}
                </Link>
                <button onClick={() => void begin(id)}>{t("Two devices", "Два устройства")}</button>
              </div>
            </div>
          ))}
        </div>
        {message && <p className="feedback try" role="status">{message}</p>}
      </section>

      <section aria-labelledby="proj-title">
        <div className="section-title">
          <h2 id="proj-title">{B("Monthly projects", "Проекты месяца")}</h2>
          <Link href={playBase + "project"}>{t("Same-device round", "На одном устройстве")} →</Link>
        </div>
        <div className="proj-row">
          {discover.projects.map((project) => (
            <article className="proj" key={project.id}>
              <span className="month-no" aria-hidden="true">{project.month}</span>
              <h3>{project.en}</h3>
              <p lang="ru">{project.ru}</p>
              <button onClick={() => void begin("project", project.id)}>
                {t("Write on two devices", "Писать на двух устройствах")}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="panel" aria-labelledby="rejoin-title">
        <h2 id="rejoin-title">{B("Rejoin a round", "Вернуться в раунд")}</h2>
        {!sessions.length && <p>{t("No open round.", "Нет открытого раунда.")}</p>}
        {sessions.map((session) => (
          <Link key={session.id} className="lessonlink" href={"/workspace/" + journey + "/together/" + session.id}>
            <Icon name={gameIcon[session.activity] || "play"} size={20} />
            {t(
              activities.find(([id]) => id === session.activity)?.[2] || "Round",
              activities.find(([id]) => id === session.activity)?.[3] || "Раунд"
            )}{" "}
            · {session.position + 1} / {session.cardIds.length}
          </Link>
        ))}
        <p>
          <Link href={"/workspace/" + journey + "/memories"}>
            <Icon name="camera" size={18} /> {t("Private and shared memories", "Личные и общие воспоминания")} →
          </Link>
        </p>
      </section>

      {savedIds.length > 0 && (
        <section className="panel">
          <h2>{B("Saved cards", "Сохранённые карточки")}</h2>
          {discover.cards
            .filter((item) => savedIds.includes(item.id))
            .map((item) => (
              <p className="line" key={item.id}>
                <span lang="en">{item.en}</span>
                <span lang="ru">{item.ru}</span>
              </p>
            ))}
        </section>
      )}
    </div>
  );
}
