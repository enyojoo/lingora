/**
 * The word quiz questions, shared by single-player (random) and two-phone play (seeded, so both phones and the
 * server build exactly the same question from the same seed).
 */
export type Lang = "en" | "ru";
export type WordTriple = readonly [string, string, string];
export type GameKind = "dash" | "find" | "listen";

export type Question = {
  prompt: string; // shown large
  promptLang: Lang;
  hear?: string; // audio for this question
  options: string[];
  optionLang: Lang;
  answer: number;
  reveal: string; // the pair shown after answering
  term: string; // the word being practised, as it is saved in the learner's vocabulary
};

/** A small, fast, repeatable random generator: the same seed always gives the same sequence. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith<T>(items: readonly T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** One question for one word, with three believable wrong answers drawn from `universe`. */
export function buildQuestion(game: GameKind, w: WordTriple, universe: readonly WordTriple[], target: Lang, rand: () => number): Question {
  const native: Lang = target === "en" ? "ru" : "en";
  const [, tw, nw] = w;
  const others = shuffleWith(universe.filter((x) => x[1] !== tw && x[2] !== nw), rand);
  const wrong = [...new Map(others.map((o) => [game === "find" ? o[1] : o[2], o])).values()].slice(0, 3);
  const reveal = tw + " · " + nw;
  if (game === "find") {
    const options = shuffleWith([tw, ...wrong.map((o) => o[1])], rand);
    return { prompt: nw, promptLang: native, options, optionLang: target, answer: options.indexOf(tw), reveal, term: tw };
  }
  const options = shuffleWith([game === "listen" ? tw : nw, ...wrong.map((o) => (game === "listen" ? o[1] : o[2]))], rand);
  return game === "listen"
    ? { prompt: "", promptLang: target, hear: tw, options, optionLang: target, answer: options.indexOf(tw), reveal, term: tw }
    : { prompt: tw, promptLang: target, hear: tw, options, optionLang: native, answer: options.indexOf(nw), reveal, term: tw };
}

/** The words a quiz can use (both sides present), in the lesson's own order. */
export const usableWords = (words: readonly WordTriple[]) => words.filter((w) => w[1] && w[2]);

/** The wrong-answer pool: a lesson's usable words plus words from other lessons that do not repeat them. */
export function questionUniverse(usable: readonly WordTriple[], pool: readonly WordTriple[]): WordTriple[] {
  return [...usable, ...pool.filter((p) => !usable.some((u) => u[1] === p[1]))];
}

export const DUEL_LENGTH = 10;

/** Which words (as indices into the usable list) a two-phone round asks about, in order. */
export function duelDeck(usableCount: number, rand: () => number, length = DUEL_LENGTH): number[] {
  return shuffleWith(Array.from({ length: usableCount }, (_, i) => i), rand).slice(0, length);
}

/** The question at one position of a two-phone round: the same on both phones and on the server. */
export function duelQuestion(
  game: GameKind,
  usable: readonly WordTriple[],
  pool: readonly WordTriple[],
  target: Lang,
  seed: string,
  deck: readonly number[],
  position: number
): Question | null {
  const w = usable[deck[position]];
  if (!w) return null;
  return buildQuestion(game, w, questionUniverse(usable, pool), target, seeded(seed + ":" + position));
}
