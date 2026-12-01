import library from "../data/care-ideas.v1.json" with { type: "json" };
import type { LoveKey, Tag } from "./insights.ts";

export type Effort = "quick" | "medium" | "big";
export type Idea = {
  id: string;
  language: LoveKey;
  effort: Effort;
  fit?: Tag[];
  avoid?: Tag[];
  en: string;
  ru: string;
};
export type Phrase = { language: LoveKey; en: string; ru: string };

export const ideas = (library as unknown as { ideas: Idea[] }).ideas;
export const phrases = (library as unknown as { phrases: Phrase[] }).phrases;

/** Small stable hash so suggestions rotate weekly without randomness at render time. */
export function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/** ISO-like week number, so both partners see the same weekly rhythm. */
export function weekOf(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return d.getUTCFullYear() * 100 + Math.ceil(((d.getTime() - start) / 86400000 + 1) / 7);
}

const rankWeight = [5, 3.5, 2.2, 1.2, 0.6];

export type Suggestion = { idea: Idea; reasons: { language: LoveKey; rank: number | null; tags: Tag[] } };

/**
 * Ways to show care to a partner, best first.
 * `partnerLove` is their ranked list (most important first), `partnerTags` come from their shared
 * personality profile. Either may be missing; suggestions then lean on what is known.
 * Skipped ideas never return; completed ones come back only after everything else.
 */
export function suggestIdeas(input: {
  partnerLove: LoveKey[] | null;
  partnerTags: Tag[];
  skipped?: Iterable<string>;
  done?: Iterable<string>;
  week: number;
  seed: string;
  count?: number;
}): Suggestion[] {
  const count = input.count ?? 3;
  const skipped = new Set(input.skipped ?? []);
  const done = new Set(input.done ?? []);
  const scored = ideas
    .filter((idea) => !skipped.has(idea.id))
    .map((idea) => {
      const rank = input.partnerLove ? input.partnerLove.indexOf(idea.language) : -1;
      let score = input.partnerLove && rank >= 0 ? rankWeight[rank] : 1.5;
      const matched = (idea.fit ?? []).filter((t) => input.partnerTags.includes(t));
      score += matched.length;
      score -= 2 * (idea.avoid ?? []).filter((t) => input.partnerTags.includes(t)).length;
      if (done.has(idea.id)) score -= 100;
      score += hash(idea.id + ":" + input.week + ":" + input.seed) * 0.9;
      return { idea, score, matched, rank: rank >= 0 ? rank : null };
    })
    .sort((a, b) => b.score - a.score);
  const picked: typeof scored = [];
  for (const item of scored) {
    if (picked.length >= count) break;
    // Keep the set varied: at most two from one love language.
    if (picked.filter((p) => p.idea.language === item.idea.language).length >= 2) continue;
    picked.push(item);
  }
  // Make sure at least one suggestion is quick, so there is always something doable today.
  if (picked.length === count && !picked.some((p) => p.idea.effort === "quick")) {
    const quick = scored.find((s) => s.idea.effort === "quick" && !picked.includes(s));
    if (quick) picked[count - 1] = quick;
  }
  return picked.map((p) => ({ idea: p.idea, reasons: { language: p.idea.language, rank: p.rank, tags: p.matched } }));
}

/** A short phrase to say in the partner's language that matches an idea's love language. */
export function phraseFor(language: LoveKey, week: number, seed: string): Phrase | null {
  const pool = phrases.filter((p) => p.language === language);
  if (!pool.length) return null;
  return pool[Math.floor(hash(language + ":" + week + ":" + seed) * pool.length) % pool.length];
}
