import { z } from "zod";
// A normal JSON import, like every other data file: the bundler packs it into the build. Reading it from
// disk at startup worked locally but the file was missing from the Vercel function, so the lesson page returned 500.
import raw from "../data/guided-authors.v1.json" with { type: "json" };
import type { Pair, Round } from "./guided.ts";

const en = z.string().regex(/[A-Za-z]/);
const ru = z.string().regex(/[А-Яа-яЁё]/);
const pair = z.tuple([en, ru]);

const roundPatch = z
  .object({
    task: pair.optional(),
    model: pair.optional(),
    audio: z.string().optional(),
    choices: z.array(z.string()).min(2).optional(),
    correct: z.number().int().nonnegative().optional(),
    picture: z.enum(["faces", "menu"]).optional(),
    partner: pair.optional(),
    soloCue: pair.optional(),
    extra: z.boolean().optional(),
    order: z.array(z.string()).optional(),
  })
  .strict();

const conversationRound = roundPatch
  .extend({
    key: z.string().regex(/^[a-z][a-z0-9]{0,24}$/),
    task: pair,
  })
  .strict();

const warmupExtra = z
  .object({
    key: z.string().regex(/^[a-z][a-z0-9]{0,24}$/),
    task: pair,
    model: pair.optional(),
    extra: z.literal(true).default(true),
  })
  .strict();

const lessonAuthor = z
  .object({
    warmup: z.object({
      recall: z.object({ task: pair, model: pair.optional() }),
      exchange: z
        .object({ task: pair, model: pair.optional(), extra: z.literal(true).default(true) })
        .optional(),
      extras: z.array(warmupExtra).optional(),
    }),
    listening: z.object({
      listen0: z.object({ task: pair }),
      listen1: z.object({ task: pair }),
      listen2: z.object({ task: pair }),
    }),
    practice: z.object({
      pattern: z.object({ task: pair }),
      vary: z.object({ task: pair, extra: z.literal(true).default(true) }),
    }),
    conversation: z.array(conversationRound).min(1),
  })
  .strict();

export const guidedAuthors = z.record(
  z.string().regex(/^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$/),
  lessonAuthor
);

export type LessonAuthor = z.infer<typeof lessonAuthor>;
export type GuidedAuthors = z.infer<typeof guidedAuthors>;

export const authors = guidedAuthors.parse(raw);

export function applyAuthors(
  id: string,
  rounds: Round[],
  personalMenu?: { choices: string[]; correct: number; menuCaption: Pair }
): Round[] {
  const manifest = authors[id];
  if (!manifest) return rounds;

  const patch = (roundId: string, fields: z.infer<typeof roundPatch>) => {
    const round = rounds.find((r) => r.id === roundId);
    if (!round) return;
    Object.assign(round, fields);
  };

  patch("warmup.recall", manifest.warmup.recall);
  if (manifest.warmup.exchange) {
    patch("warmup.exchange", {
      task: manifest.warmup.exchange.task,
      model: manifest.warmup.exchange.model,
      extra: true,
    });
  }

  const recallIdx = rounds.findIndex((r) => r.id === "warmup.recall");
  const exchangeIdx = rounds.findIndex((r) => r.id === "warmup.exchange");
  let insertAt = exchangeIdx >= 0 ? exchangeIdx + 1 : recallIdx + 1;
  for (const extra of manifest.warmup.extras ?? []) {
    rounds.splice(insertAt++, 0, {
      stage: "warmup",
      id: "warmup." + extra.key,
      task: extra.task,
      model: extra.model,
      extra: true,
    });
  }

  patch("listening.listen0", manifest.listening.listen0);
  patch("listening.listen1", manifest.listening.listen1);
  patch("listening.listen2", { ...manifest.listening.listen2, extra: true });

  patch("practice.pattern", manifest.practice.pattern);
  patch("practice.vary", {
    ...manifest.practice.vary,
    extra: true,
  });

  const missionIdx = rounds.findIndex((r) => r.id === "conversation.mission");
  let convAt = missionIdx >= 0 ? missionIdx : rounds.length;
  for (const conv of manifest.conversation) {
    const detail: Partial<Round> = {
      task: conv.task,
      model: conv.model,
      audio: conv.audio,
      choices: conv.choices,
      correct: conv.correct,
      picture: conv.picture,
      partner: conv.partner,
      soloCue: conv.soloCue,
      extra: conv.extra,
      order: conv.order,
    };
    if (conv.picture === "menu" && personalMenu) {
      detail.menuCaption = personalMenu.menuCaption;
      if (conv.choices === undefined && personalMenu.choices.length) {
        detail.choices = personalMenu.choices;
        detail.correct = personalMenu.correct;
      }
    }
    rounds.splice(convAt++, 0, {
      ...detail,
      stage: "conversation",
      id: "conversation." + conv.key,
      task: conv.task,
    });
  }

  return rounds;
}