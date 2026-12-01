"use client";
import { useState } from "react";
import { memoryTiles, matches, type Tile } from "../../lib/study";
import { AudioButton, type Triple, type Pair, type Target } from "../activities";
import type { Translate } from "../../lib/demo";
export function MemoryMatch({
  words,
  t,
  target = "en",
}: {
  words: Triple[];
  t: Translate;
  target?: Target;
}) {
  const [tiles, setTiles] = useState<Tile[]>([]),
    [picked, pick] = useState<number[]>([]),
    [solved, solve] = useState<number[]>([]);
  const [message, announce] = useState("");
  function restart() {
    setTiles(memoryTiles(words));
    pick([]);
    solve([]);
    announce("");
  }
  function turn(i: number) {
    if (
      picked.includes(i) ||
      picked.length === 2 ||
      solved.includes(tiles[i].pair)
    )
      return;
    if (!picked.length) {
      pick([i]);
      announce("");
      return;
    }
    if (matches(tiles[picked[0]], tiles[i])) {
      solve([...solved, tiles[i].pair]);
      pick([]);
      announce(t("Pair found.", "Пара найдена."));
    } else {
      pick([...picked, i]);
      announce(
        t(
          "Different meanings. Try another pair.",
          "Значения разные. Попробуй другую пару."
        )
      );
    }
  }
  return (
    <section>
      <h3>{t("Memory match", "Найди пару")}</h3>
      <p>
        {target === "ru"
          ? t(
              "Turn over two tiles. Match each Russian word with its English translation.",
              "Открой две карточки. Найди английский перевод каждого русского слова."
            )
          : t(
              "Turn over two tiles. Match each English word with its Russian translation.",
              "Открой две карточки. Найди русский перевод каждого английского слова."
            )}
      </p>
      <button onClick={restart}>
        {tiles.length
          ? t("Restart game", "Начать заново")
          : t("Start matching", "Начать игру")}
      </button>
      <div className="tile-grid">
        {tiles.map((tile, i) => {
          const done = solved.includes(tile.pair),
            open = done || picked.includes(i);
          return (
            <button
              key={i}
              aria-label={
                i +
                1 +
                " · " +
                (open ? tile.text : t("Hidden tile", "Закрытая карточка"))
              }
              disabled={done || picked.length === 2 || picked.includes(i)}
              onClick={() => turn(i)}
            >
              {open ? tile.text : "◆ " + (i + 1)}
              {done ? " ✓" : ""}
            </button>
          );
        })}
      </div>
      <p role="status">
        {tiles.length > 0 && solved.length * 2 === tiles.length
          ? t("All pairs matched!", "Все пары найдены!")
          : message}
      </p>
      {picked.length === 2 && (
        <button
          onClick={() => {
            pick([]);
            announce("");
          }}
        >
          {t("Try another pair", "Выбрать другую пару")}
        </button>
      )}
    </section>
  );
}
export function RolePlay({
  lines,
  t,
  scene,
  target = "en",
}: {
  lines: Pair[];
  t: Translate;
  scene: Pair;
  target?: Target;
}) {
  const native = target === "en" ? "ru" : "en";
  const [role, swap] = useState(0),
    [turn, setTurn] = useState(0),
    [hint, reveal] = useState(false);
  const finished = turn === lines.length;
  return (
    <section className="prompt">
      <h3>{t("Rehearse a role", "Репетиция диалога")}</h3>
      <p>
        {t("You play", "Твоя роль")} {role ? "B" : "A"}.{" "}
        {t(
          "Use an invented answer or skip a line.",
          "Можно придумать ответ или пропустить реплику."
        )}
      </p>
      {!finished && (
        <>
          <small>
            {turn + 1} / {lines.length}
          </small>
          <p lang={native}>{lines[turn][1]}</p>
          {(turn % 2 !== role || hint) && (
            <>
              <p lang={target}>{lines[turn][0]}</p>
              <AudioButton
                t={t}
                language={target}
                phrase={lines[turn][0].replace(/^[AB]:\s*/, "")}
              />
            </>
          )}
          {turn % 2 === role && (
            <button onClick={() => reveal(!hint)} aria-pressed={hint}>
              {target === "ru"
                ? t("Russian cue", "Подсказка на русском")
                : t("English cue", "Подсказка на английском")}
            </button>
          )}{" "}
          <button
            onClick={() => {
              setTurn(turn + 1);
              reveal(false);
            }}
          >
            {t("Next line / skip", "Следующая реплика / пропустить")}
          </button>
        </>
      )}
      {finished && (
        <>
          <p role="status">{t("Scene complete.", "Диалог завершён.")}</p>
          <h3>{t("Try a new scene", "Новая ситуация")}</h3>
          <p>{t(...scene)}</p>
        </>
      )}
      <button
        onClick={() => {
          swap(1 - role);
          setTurn(0);
          reveal(false);
        }}
      >
        {t("Swap roles and restart", "Поменяться ролями и начать заново")}
      </button>
    </section>
  );
}
