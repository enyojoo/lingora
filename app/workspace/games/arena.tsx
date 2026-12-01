"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { translator, type Mode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { Select } from "../../select";
import { speak, stopSpeaking } from "../../../lib/speech";
import type { Pair, Triple } from "../../activities";
import { Swap } from "../../swap-label";
import { noteMistake } from "../study-actions";
import { openDuel } from "../duel-actions";
import { markGamePlayed } from "../../../lib/today";
import { buildQuestion, type GameKind, type Question } from "../../../lib/word-game";

type Lang = "en" | "ru";
type GameId = "dash" | "find" | "listen" | "build" | "scramble";

const shuffle = <T,>(items: T[]): T[] => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const clean = (s: string) => s.replace(/\s*[…/].*$/, "").trim();

function makeQuestions(game: GameId, words: Triple[], pool: Triple[], target: Lang, only?: number[]): Question[] {
  const usable = words.filter((w) => w[1] && w[2]);
  const picks = (only ? only.map((i) => usable[i]).filter(Boolean) : shuffle(usable)).slice(0, 10);
  const universe = [...usable, ...pool.filter((p) => !usable.some((u) => u[1] === p[1]))];
  // The same builder the two-phone round uses; here the order is simply random.
  return picks.map((w) => buildQuestion(game as GameKind, w, universe, target, Math.random));
}

function Quiz({
  game, words, pool, target, t, names, onMiss, onRound, onDuel,
}: {
  game: "dash" | "find" | "listen"; words: Triple[]; pool: Triple[]; target: Lang; t: ReturnType<typeof translator>; names: [string, string];
  /** Called with the word when the learner picks a wrong answer. */
  onMiss?: (term: string) => void;
  /** Called once when a round is completed. */
  onRound?: () => void;
  /** Starts the same game on two phones. Given only when the pair can play together. */
  onDuel?: () => Promise<void>;
}) {
  const [pairing, startPair] = useTransition();
  const [pairProblem, setPairProblem] = useState(false);
  const [qs, setQs] = useState<Question[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [wrongIdx, setWrongIdx] = useState<number[]>([]);
  const [turns, setTurns] = useState(false);
  const [sound, setSound] = useState(true);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [streak, setStreak] = useState(0);
  const [slow, setSlow] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  const q = qs?.[i];
  const player = turns ? i % 2 : 0;
  const finished = qs !== null && i >= qs.length;
  useEffect(() => {
    if (finished) onRound?.();
  }, [finished, onRound]);

  const say = useCallback((text: string) => {
    if (sound) void speak(text, target, slow).catch(() => undefined);
  }, [sound, target, slow]);

  function start(only?: number[]) {
    const next = makeQuestions(game, words, pool, target, only);
    setQs(next); setI(0); setPicked(null); setWrongIdx([]); setScore([0, 0]); setStreak(0);
    if (game === "listen" && next[0]?.hear) void speak(next[0].hear, target, slow).catch(() => undefined);
  }
  function choose(n: number) {
    if (!q || picked !== null) return;
    setPicked(n);
    if (n === q.answer) {
      setScore((s) => (player ? [s[0], s[1] + 1] : [s[0] + 1, s[1]]));
      setStreak((s) => s + 1);
      if (q.hear) say(q.hear);
    } else {
      setStreak(0);
      setWrongIdx((w) => [...w, i]);
      // Only the signed-in player's own mistakes go to their review (partner turns do not).
      if (player === 0) onMiss?.(q.term);
    }
  }
  function next() {
    const n = i + 1;
    setI(n); setPicked(null); stopSpeaking();
    const upcoming = qs?.[n];
    if (game === "listen" && upcoming?.hear) say(upcoming.hear);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!qs || finished) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.closest?.(".select")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && picked === null) choose(n - 1);
      else if ((e.key === "Enter" || e.key === " ") && picked !== null && document.activeElement?.tagName !== "BUTTON") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (picked !== null) nextRef.current?.focus();
  }, [picked]);

  if (!qs)
    return (
      <div className="quiz-start">
        <p>
          {game === "dash" && t("See a word, pick its meaning. Ten quick rounds, no timer.", "Видите слово, выбираете перевод. Десять быстрых раундов, без таймера.")}
          {game === "find" && t("Read the meaning, find the word. Ten rounds, no timer.", "Читаете перевод, ищете слово. Десять раундов, без таймера.")}
          {game === "listen" && t("Listen, then pick the word you heard. Replay as often as you like.", "Слушаете и выбираете услышанное слово. Повторять можно сколько угодно.")}
        </p>
        <label className="check">
          <input type="checkbox" checked={turns} onChange={(e) => setTurns(e.target.checked)} />
          {t("Take turns on one screen (you and your partner)", "Играть по очереди на одном экране (вы и партнёр)")}
        </label>
        <div className="row">
          <button className="primary" onClick={() => start()} disabled={words.filter((w) => w[1] && w[2]).length < 2}>
            <Icon name="play" size={18} /> {t("Start", "Начать")}
          </button>
          {onDuel && (
            <button
              disabled={pairing || words.filter((w) => w[1] && w[2]).length < 4}
              aria-busy={pairing}
              onClick={() =>
                startPair(async () => {
                  setPairProblem(false);
                  try {
                    await onDuel();
                  } catch (error) {
                    const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest?: string }).digest) : "";
                    if (digest.startsWith("NEXT_REDIRECT")) throw error;
                    setPairProblem(true);
                  }
                })
              }
            >
              <Icon name="together" size={18} /> {t("Play together on two phones", "Играть вдвоём на двух телефонах")}
            </button>
          )}
        </div>
        {pairProblem && <p role="alert" className="feedback try">{t("Could not start the game for two. Try again.", "Не удалось начать игру на двоих. Попробуйте ещё раз.")}</p>}
      </div>
    );

  if (finished) {
    const missed = wrongIdx.map((n) => qs[n]);
    const total = qs.length;
    return (
      <div className="quiz-end">
        <h3>{turns ? t("You both did great.", "У вас обоих отлично получилось.") : t("Round complete!", "Раунд завершён!")}</h3>
        <p className="big-score">
          {turns ? (
            <>
              {names[0]} {score[0]} · {names[1]} {score[1]}
            </>
          ) : (
            <>
              {score[0]} / {total}
            </>
          )}
        </p>
        {missed.length > 0 && (
          <>
            <p>{t("Worth another look:", "Стоит повторить:")}</p>
            <ul className="steps-list">
              {missed.map((m) => (
                <li key={m.reveal}>{m.reveal}</li>
              ))}
            </ul>
          </>
        )}
        <div className="row">
          <button className="primary" onClick={() => start()}>{t("Play again", "Ещё раз")}</button>
          {missed.length > 0 && (
            <button onClick={() => start(wrongIdx.map((n) => words.findIndex((w) => qs[n].reveal.startsWith(w[1]))).filter((n) => n >= 0))}>
              {t("Practise the missed ones", "Повторить ошибки")}
            </button>
          )}
        </div>
      </div>
    );
  }

  const right = picked !== null && picked === q!.answer;
  return (
    <div className="quiz">
      <div className="scorebar">
        <span className="chip">{i + 1} / {qs.length}</span>
        {turns ? (
          <span className={"chip " + (player ? "rose" : "")}>{t("Your turn", "Ходит")}: {names[player]}</span>
        ) : (
          streak > 1 && <span className="chip gold">{streak} {t("in a row", "подряд")}</span>
        )}
        <span className="grow" />
        <button type="button" className="pill" aria-pressed={sound} onClick={() => setSound(!sound)}><Swap on={sound} idle={t("Sound off", "Звук выключен")} active={t("Sound on", "Звук включён")} /></button>
        {game === "listen" && <button type="button" className="pill" aria-pressed={slow} onClick={() => setSlow(!slow)}>{t("Slow", "Медленно")}</button>}
      </div>
      <div className="quiz-prompt" lang={q!.promptLang}>
        {game === "listen" ? (
          <button className="primary big" onClick={() => q!.hear && void speak(q!.hear, target, slow).catch(() => undefined)}>
            <Icon name="headphones" size={26} /> {t("Play word", "Послушать слово")}
          </button>
        ) : (
          <strong>{q!.prompt}</strong>
        )}
        {game === "dash" && q!.hear && (
          <button type="button" className="ghost" onClick={() => void speak(q!.hear!, target, slow).catch(() => undefined)}>
            <Icon name="play" size={16} /> {t("Hear it", "Послушать")}
          </button>
        )}
      </div>
      <div className="opt-grid" role="group" aria-label={t("Answers", "Ответы")}>
        {q!.options.map((o, n) => (
          <button
            key={o + n}
            lang={q!.optionLang}
            className={"opt" + (picked !== null ? (n === q!.answer ? " right" : n === picked ? " wrong" : " dim") : "")}
            onClick={() => choose(n)}
            disabled={picked !== null}
          >
            <kbd aria-hidden="true">{n + 1}</kbd> {o}
          </button>
        ))}
      </div>
      <div className="quiz-foot" role="status" aria-live="polite">
        {picked !== null && (
          <>
            <p className={"feedback " + (right ? "good" : "try")}>
              <Icon name={right ? "sparkles" : "idea"} size={18} /> {right ? t("Yes!", "Верно!") : t("Not quite:", "Почти:")} {q!.reveal}
            </p>
            <button ref={nextRef} className="primary" onClick={next}>
              <Swap on={i + 1 === qs.length} idle={t("Next", "Дальше")} active={t("See results", "Результат")} /> <Icon name="next" size={18} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ───────── tile games ───────── */
function TileGame({
  items, kind, target, t, onRound,
}: {
  items: { say: string; hint: string; parts: string[]; join: string }[];
  kind: "build" | "scramble"; target: Lang; t: ReturnType<typeof translator>;
  onRound?: () => void;
}) {
  const [order, setOrder] = useState<number[] | null>(null);
  const [n, setN] = useState(0);
  const [tiles, setTiles] = useState<{ id: number; text: string }[]>([]);
  const [placed, setPlaced] = useState<number[]>([]);
  const [done, setDone] = useState(0);
  const [status, setStatus] = useState<"" | "right" | "wrong">("");
  const item = order ? items[order[n]] : null;
  const finished = order !== null && n >= order.length;
  useEffect(() => {
    if (finished) onRound?.();
  }, [finished, onRound]);
  const load = useCallback((idx: number, ord: number[]) => {
    const it = items[ord[idx]];
    if (!it) return;
    let arranged = shuffle(it.parts.map((text, id) => ({ id, text })));
    if (arranged.length > 1 && arranged.every((x, k) => x.id === k)) arranged = [...arranged].reverse();
    setTiles(arranged); setPlaced([]); setStatus("");
  }, [items]);
  function start() {
    const ord = shuffle(items.map((_, k) => k)).slice(0, 6);
    setOrder(ord); setN(0); setDone(0); load(0, ord);
  }
  function place(id: number) {
    if (!item || status === "right" || placed.includes(id)) return;
    const next = [...placed, id];
    setPlaced(next);
    if (next.length === item.parts.length) {
      const ok = next.every((p, k) => item.parts[p] === item.parts[k]) || next.map((p) => item.parts[p]).join(item.join) === item.parts.join(item.join);
      setStatus(ok ? "right" : "wrong");
      if (ok) { setDone((d) => d + 1); void speak(item.say, target).catch(() => undefined); }
    } else setStatus("");
  }
  function hint() {
    if (!item || status === "right") return;
    const need = item.parts[placed.length];
    const tile = tiles.find((x) => !placed.includes(x.id) && x.text === need);
    if (tile) place(tile.id);
  }
  if (!order)
    return (
      <div className="quiz-start">
        <p>
          {kind === "build"
            ? t("Rebuild each sentence from its pieces. The meaning is shown to help you.", "Соберите каждую фразу из частей. Перевод подскажет.")
            : t("Unscramble the letters to spell each word. The meaning is shown to help you.", "Расставьте буквы и составьте слово. Перевод подскажет.")}
        </p>
        <button className="primary" onClick={start} disabled={items.length === 0}>
          <Icon name="play" size={18} /> {t("Start", "Начать")}
        </button>
        {items.length === 0 && <p className="hint">{t("This lesson has nothing suitable for this game. Try another lesson.", "В этом уроке нет подходящего материала. Выберите другой урок.")}</p>}
      </div>
    );
  if (finished)
    return (
      <div className="quiz-end">
        <h3>{t("Nicely done!", "Отлично!")}</h3>
        <p className="big-score">{done} / {order.length}</p>
        <button className="primary" onClick={start}>{t("Play again", "Ещё раз")}</button>
      </div>
    );
  return (
    <div className="quiz">
      <div className="scorebar">
        <span className="chip">{n + 1} / {order.length}</span>
        <span className="grow" />
        <button className="pill" onClick={() => void speak(item!.say, target).catch(() => undefined)}>
          <Icon name="play" size={14} /> {t("Hear it", "Послушать")}
        </button>
      </div>
      <div className="quiz-prompt"><strong>{item!.hint}</strong></div>
      <div className={"answer-row " + status} lang={target} aria-live="polite">
        {placed.length === 0 && <span className="placeholder">{t("Tap the pieces in order", "Нажимайте части по порядку")}</span>}
        {placed.map((id) => (
          <button key={id} className="tile-btn" onClick={() => status !== "right" && setPlaced(placed.filter((p) => p !== id))}>
            {tiles.find((x) => x.id === id)?.text}
          </button>
        ))}
      </div>
      <div className="tile-bank" lang={target}>
        {tiles.map((x) => (
          <button key={x.id} className="tile-btn" disabled={placed.includes(x.id) || status === "right"} onClick={() => place(x.id)}>
            {x.text}
          </button>
        ))}
      </div>
      <div className="quiz-foot" role="status" aria-live="polite">
        {status === "wrong" && <p className="feedback try"><Icon name="idea" size={18} /> {t("Close. Tap a piece to take it back, or use a hint.", "Близко. Нажмите на часть, чтобы убрать её, или возьмите подсказку.")}</p>}
        {status === "right" && <p className="feedback good"><Icon name="sparkles" size={18} /> {t("Yes!", "Верно!")} {item!.say}</p>}
        <div className="row">
          {status !== "right" ? (
            <>
              <button onClick={hint}><Icon name="idea" size={18} /> {t("Hint", "Подсказка")}</button>
              <button className="ghost" onClick={() => { setN(n + 1); load(n + 1, order); }}>{t("Skip", "Пропустить")}</button>
            </>
          ) : (
            <button className="primary" onClick={() => { setN(n + 1); load(n + 1, order); }}>
              <Swap on={n + 1 === order.length} idle={t("Next", "Дальше")} active={t("See results", "Результат")} /> <Icon name="next" size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export type LessonOption = { id: string; en: string; ru: string };

const games: { id: GameId; icon: "layers" | "search" | "headphones" | "puzzle" | "edit"; en: string; ru: string; sub: [string, string] }[] = [
  { id: "dash", icon: "layers", en: "Word Dash", ru: "Угадай перевод", sub: ["See the word, pick the meaning", "Слово видно, выбираете перевод"] },
  { id: "find", icon: "search", en: "Word Finder", ru: "Найди слово", sub: ["See the meaning, find the word", "Перевод виден, ищете слово"] },
  { id: "listen", icon: "headphones", en: "Listen and Pick", ru: "Услышь и выбери", sub: ["Hear it, then pick what you heard", "Слушаете и выбираете услышанное"] },
  { id: "build", icon: "puzzle", en: "Sentence Builder", ru: "Собери фразу", sub: ["Put the pieces in order", "Расставьте части по порядку"] },
  { id: "scramble", icon: "edit", en: "Letter Scramble", ru: "Составь слово", sub: ["Unscramble the letters", "Составьте слово из букв"] },
];

export function GameArena({
  mode, target, journey, lesson, lessons, words, pool, phrases, names, record = false, canDuel = false,
}: {
  mode: Mode; target: Lang; journey: string; lesson: string; lessons: LessonOption[];
  words: Triple[]; pool: Triple[]; phrases: Pair[]; names: [string, string];
  /** True for the learner: missed words go into their review, quietly. */
  record?: boolean;
  /** True when both partners are in the journey, so a game for two phones can start. */
  canDuel?: boolean;
}) {
  const t = translator(mode);
  const onMiss = record
    ? (term: string) => void noteMistake(journey, lesson, term).catch(() => undefined)
    : undefined;
  const onRound = useCallback(() => markGamePlayed(journey), [journey]);
  const router = useRouter();
  const selected = useSearchParams().get("game");
  const game = games.find((item) => item.id === selected)?.id ?? "dash";
  const gameUrl = (lessonId: string, gameId: GameId) =>
    "/workspace/" + journey + "/games?" + new URLSearchParams({ lesson: lessonId, game: gameId });
  function selectGame(id: GameId) {
    if (id !== game) window.history.pushState(null, "", gameUrl(lesson, id));
  }
  const sentences = phrases
    .map(([tp, np]) => ({ tp: clean(tp), np }))
    .filter((p) => p.tp.split(/\s+/).length >= 3 && !/[…/]/.test(p.tp))
    .map((p) => ({ say: p.tp, hint: p.np, parts: p.tp.split(/\s+/), join: " " }));
  const scrambles = words
    .map(([, tw, nw]) => ({ tw: clean(tw), nw }))
    .filter((w) => /^[\p{L}'’-]+$/u.test(w.tw) && Array.from(w.tw).length >= 4 && Array.from(w.tw).length <= 11)
    .map((w) => ({ say: w.tw, hint: w.nw, parts: Array.from(w.tw.toLowerCase()), join: "" }));
  return (
    <div className="arena">
      <div className="arena-head">
        <label className="grow">
          {t("Lesson", "Урок")}
          <Select
            label={t("Lesson", "Урок")}
            value={lesson}
            onChange={(value) => router.push(gameUrl(value, game))}
            options={lessons.map((l) => {
              const num = Number(l.id.slice(-3)) || 0;
              return { value: l.id, label: num + " · " + t(l.en, l.ru), group: t("Month", "Месяц") + " " + Math.ceil(num / 12) };
            })}
          />
        </label>
      </div>
      <div className="game-tabs" role="tablist" aria-label={t("Games", "Игры")}>
        {games.map((g) => (
          <button key={g.id} role="tab" aria-selected={g.id === game} className="game-tab" onClick={() => selectGame(g.id)}>
            <Icon name={g.icon} size={20} />
            <span>
              <b>{t(g.en, g.ru)}</b>
              <small>{t(g.sub[0], g.sub[1])}</small>
            </span>
          </button>
        ))}
      </div>
      <section className="panel arena-board" key={lesson + game} role="tabpanel">
        {(game === "dash" || game === "find" || game === "listen") && (
          <Quiz game={game} words={words} pool={pool} target={target} t={t} names={names} onMiss={onMiss} onRound={onRound} onDuel={canDuel ? () => openDuel(journey, lesson, game) : undefined} />
        )}
        {game === "build" && <TileGame kind="build" items={sentences} target={target} t={t} onRound={onRound} />}
        {game === "scramble" && <TileGame kind="scramble" items={scrambles} target={target} t={t} onRound={onRound} />}
      </section>
    </div>
  );
}
