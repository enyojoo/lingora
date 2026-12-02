import { loveMeta, tagsFor, type LoveKey, type Tag, type TraitKey } from "./insights.ts";
import { phraseFor, suggestIdeas, weekOf } from "./care.ts";

export type SharedInsights = {
  love: { receive: LoveKey[]; give: LoveKey[] | null; note: string } | null;
  personality: { scores: Record<TraitKey, number> } | null;
  sharesLove: boolean;
  sharesPersonality: boolean;
} | null;

export type IdeaView = {
  id: string;
  effort: "quick" | "medium" | "big";
  text: string;
  why: string;
  status: "done" | "skip" | null;
  phrase: { text: string; gloss: string; lang: "en" | "ru" } | null;
};

export const tagText: Record<Tag, readonly [string, string]> = {
  quiet: ["prefers calm, one-to-one time", "любит спокойное общение вдвоём"],
  social: ["enjoys company and activity", "любит компанию и активность"],
  reliable: ["values follow-through", "ценит надёжность и обещания"],
  spontaneous: ["enjoys a little surprise", "любит небольшие сюрпризы"],
  reassure: ["appreciates reassurance", "ценит поддержку и уверенность"],
  novel: ["enjoys something new", "любит новое"],
  gentle: ["values tenderness", "ценит нежность"],
};

/** Ideas for showing care to a partner, shaped for display in the viewer's language. */
export function buildIdeas(input: {
  mode: "en" | "ru";
  userId: string;
  shared: SharedInsights;
  feedback: { idea_id: string; status: string }[];
  partnerNative: "en" | "ru" | null | undefined;
  myNative: "en" | "ru" | null | undefined;
  count?: number;
}): IdeaView[] {
  const { mode, shared, feedback } = input;
  const t = (en: string, ru: string) => (mode === "ru" ? ru : en);
  const pick = (p: readonly [string, string]) => (mode === "ru" ? p[1] : p[0]);
  const status = new Map(feedback.map((r) => [r.idea_id, r.status as "done" | "skip"]));
  const week = weekOf();
  const target = input.partnerNative ?? "en";
  return suggestIdeas({
    partnerLove: shared?.love?.receive ?? null,
    partnerTags: tagsFor(shared?.personality?.scores),
    skipped: feedback.filter((r) => r.status === "skip").map((r) => r.idea_id),
    done: feedback.filter((r) => r.status === "done").map((r) => r.idea_id),
    week,
    seed: input.userId,
    count: input.count ?? 2,
  }).map(({ idea, reasons }) => {
    const phrase = phraseFor(idea.language, week, input.userId + idea.id);
    const why: string[] = [
      reasons.rank !== null
        ? t("Their love language", "Язык любви партнёра") + " #" + (reasons.rank + 1) + ": " + pick(loveMeta[idea.language].name)
        : pick(loveMeta[idea.language].name),
    ];
    if (reasons.tags.length) why.push(reasons.tags.map((tag) => pick(tagText[tag])).join(", "));
    return {
      id: idea.id,
      effort: idea.effort,
      text: mode === "ru" ? idea.ru : idea.en,
      why: why.join(" · "),
      status: status.get(idea.id) ?? null,
      phrase: phrase
        ? { text: phrase[target], lang: target, gloss: input.myNative && input.myNative !== target ? phrase[input.myNative] : "" }
        : null,
    };
  });
}
