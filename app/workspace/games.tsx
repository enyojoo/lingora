"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { memoryTiles, matches, type Tile } from "../../lib/study";
import { speak } from "../../lib/speech";
import { AudioButton, type Triple, type Pair, type Target } from "../activities";
import { Icon } from "../icons";
import type { Translate } from "../../lib/demo";

const noop = () => () => {};

/**
 * Match the pairs: English words on one side, their Russian translations on the other, in mixed order.
 * Tap a word, then its translation. A right pair locks; a wrong one flashes and lets go by itself.
 * Each tapped word is read aloud, so it also trains listening.
 */
export function MemoryMatch({
  words,
  t,
  target = "en",
  onMiss,
}: {
  words: Triple[];
  t: Translate;
  target?: Target;
  /** Called with the word being practised when a wrong pair is tapped. */
  onMiss?: (term: string) => void;
}) {
  // The shuffle is random, so nothing is drawn until the page is on the client.
  const client = useSyncExternalStore(noop, () => true, () => false);
  const [tiles, setTiles] = useState<Tile[]>(() => memoryTiles(words)),
    [selected, select] = useState<number | null>(null),
    [solved, solve] = useState<number[]>([]),
    [wrong, setWrong] = useState<number[]>([]),
    [message, announce] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const total = tiles.length / 2;
  const finished = total > 0 && solved.length === total;
  const sides = [
    { side: "en" as const, name: "English", lang: "en" as const },
    { side: "ru" as const, name: "Русский", lang: "ru" as const },
  ];
  // Show the language being learned first.
  if (target === "ru") sides.reverse();

  // One cell per tile, laid out pair by pair: row 0 holds the first tile of each side, and so on.
  const bySide = Object.fromEntries(sides.map(({ side }) => [side, [] as number[]]));
  tiles.forEach((tile, n) => bySide[tile.side].push(n));
  const cells = Array.from({ length: total }, (_, row) => sides.map(({ side }) => ({ side, row, i: bySide[side][row] }))).flat();

  function restart() {
    if (timer.current) clearTimeout(timer.current);
    setTiles(memoryTiles(words));
    select(null);
    solve([]);
    setWrong([]);
    announce("");
  }
  function turn(i: number) {
    const tile = tiles[i];
    if (wrong.length || solved.includes(tile.pair)) return;
    // Hearing the word is part of learning it; a device with no voice simply stays quiet.
    void speak(tile.text, tile.side).catch(() => {});
    if (selected === null || selected === i) {
      select(selected === i ? null : i);
      announce("");
      return;
    }
    const first = tiles[selected];
    // Same column: just move the selection.
    if (first.side === tile.side) {
      select(i);
      return;
    }
    if (matches(first, tile)) {
      solve([...solved, tile.pair]);
      select(null);
      announce(solved.length + 1 === total ? t("All pairs matched!", "Все пары найдены!") : t("Pair found.", "Пара найдена."));
      return;
    }
    setWrong([selected, i]);
    announce(t("Not a pair. Try again.", "Не пара. Попробуйте ещё раз."));
    // The word that was asked for, in the language being learned, goes to review.
    const asked = tiles.find((x) => x.pair === first.pair && x.side === "en");
    if (asked) onMiss?.(asked.text);
    timer.current = setTimeout(() => {
      setWrong([]);
      select(null);
      announce("");
    }, 800);
  }

  return (
    <section>
      <h3>{t("Match the pairs", "Найди пару")}</h3>
      <p>
        {target === "ru"
          ? t(
              "Tap a Russian word, then its English translation. Each word is read aloud.",
              "Нажмите русское слово, затем его английский перевод. Каждое слово озвучивается."
            )
          : t(
              "Tap an English word, then its Russian translation. Each word is read aloud.",
              "Нажмите английское слово, затем его русский перевод. Каждое слово озвучивается."
            )}
      </p>
      {client && (
        // One grid, one row per pair, so every box is the same height whatever the word.
        <div className="match-board" style={{ ["--rows" as string]: total }}>
          {sides.map(({ side, name }) => (
            <small key={side} className="match-head" lang={side}>{name}</small>
          ))}
          {cells.map(({ side, i, row }) => {
            const tile = tiles[i];
            const done = solved.includes(tile.pair);
            const cls = done ? "done" : wrong.includes(i) ? "wrong" : selected === i ? "on" : "";
            return (
              <button
                key={side + row}
                type="button"
                lang={side}
                className={cls}
                aria-pressed={selected === i}
                disabled={done}
                onClick={() => turn(i)}
              >
                <span>{tile.text}</span>
                {done && <Icon name="check" size={18} />}
              </button>
            );
          })}
        </div>
      )}
      <p role="status" className="match-status">
        {finished ? t("All pairs matched!", "Все пары найдены!") : message}
        {!finished && !message && client ? t(`${solved.length} of ${total} pairs`, `Пар: ${solved.length} из ${total}`) : ""}
      </p>
      <button type="button" onClick={restart}>
        {finished ? t("Play again", "Играть снова") : t("Shuffle", "Перемешать")}
      </button>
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
