import raw from "../data/discover.v1.json" with { type: "json" };
import { z } from "zod";

const en = z.string().regex(/[A-Za-z]/);
const ru = z.string().regex(/[А-Яа-яЁё]/);
const pair = z.tuple([en, ru]);
const level = z.enum(["A0", "A1", "A2"]);
const prompt = z.object({
  en,
  ru,
  starterEn: en,
  starterRu: ru,
});
const card = prompt.extend({
  id: z.string().regex(/^disc-\d{3}$/),
  category: z.enum([
    "introductions",
    "affection",
    "childhood",
    "culture",
    "dreams",
    "trust",
    "humor",
    "future",
    "gratitude",
    "values",
  ]),
  level,
  sensitivity: z.enum(["everyday", "optional"]),
  kind: z.enum([
    "open",
    "choice",
    "rather",
    "prediction",
    "likely",
    "compliment",
  ]),
  choices: z.array(pair).length(2).optional(),
});
const dated = prompt.extend({
  id: z.string().regex(/^date-\d{3}$/),
  level,
  guess: z.boolean(),
});
const project = prompt.extend({
  id: z.string().regex(/^project-\d{3}$/),
  month: z.number().int().min(1).max(6),
});
const extra = prompt.extend({
  id: z.string().regex(/^(story|truth)-\d{3}$/),
});
const library = z
  .object({
    version: z.literal(1),
    cards: z.array(card).length(120),
    dates: z.array(dated).length(12),
    projects: z.array(project).length(6),
    stories: z.array(extra).length(6),
    truths: z.array(extra).length(8),
  })
  .superRefine((value, ctx) => {
    const english = new Set<string>();
    value.cards.forEach((item, index) => {
      const choice =
        item.kind === "choice" || item.kind === "rather" || item.kind === "likely";
      if (choice && item.kind !== "likely" && !item.choices)
        ctx.addIssue({
          code: "custom",
          message: item.id + " needs two choices",
          path: ["cards", index, "choices"],
        });
      if (!choice && item.choices)
        ctx.addIssue({
          code: "custom",
          message: item.id + " should not have fixed choices",
          path: ["cards", index],
        });
      if (english.has(item.en))
        ctx.addIssue({
          code: "custom",
          message: "Repeated prompt",
          path: ["cards", index, "en"],
        });
      english.add(item.en);
      if (item.id !== "disc-" + String(index + 1).padStart(3, "0"))
        ctx.addIssue({
          code: "custom",
          message: "Card identity changed",
          path: ["cards", index, "id"],
        });
    });
  });

const likelyChoices: [string, string][] = [
  ["I am", "Я"],
  ["You are", "Ты"],
];
const parsed = library.parse(raw);
export const categories = [
  ["introductions", "Introductions", "Знакомство"],
  ["affection", "Affection", "Нежность"],
  ["childhood", "Childhood", "Детство"],
  ["culture", "Culture", "Культура"],
  ["dreams", "Dreams", "Мечты"],
  ["trust", "Trust and communication", "Доверие и разговор"],
  ["humor", "Humor", "Юмор"],
  ["future", "Shared future", "Общее будущее"],
  ["gratitude", "Gratitude", "Благодарность"],
  ["values", "Values and beliefs", "Ценности и взгляды"],
] as const;
export type Category = (typeof categories)[number][0];
export type Card = (typeof parsed.cards)[number] & {
  choices?: [string, string][];
};
export type Playable = {
  id: string;
  en: string;
  ru: string;
  starterEn: string;
  starterRu: string;
  level: string;
  kind: string;
  sensitivity: "everyday" | "optional";
  choices?: [string, string][];
  guess?: boolean;
};
export const activities = [
  ["discover", "open", "Conversation", "Разговор"],
  ["choice", "choice", "This or that", "То или это"],
  ["rather", "rather", "Would you rather", "Что бы ты выбрал"],
  ["prediction", "prediction", "Partner prediction", "Угадай ответ"],
  ["likely", "likely", "Who is more likely", "Кто скорее"],
  ["compliment", "compliment", "Compliments", "Комплименты"],
  ["date", "date", "Date missions", "Свидания"],
  ["mystery", "mystery", "Mystery date", "Свидание-загадка"],
  ["project", "project", "Monthly projects", "Проекты месяца"],
  ["story", "story", "Shared story", "Общая история"],
  ["truths", "truths", "Two truths and a lie", "Две правды и выдумка"],
] as const;
export type Activity = (typeof activities)[number][0];
const guessActivities = new Set<Activity>(["prediction", "truths", "mystery"]);
export function needsGuess(activity: Activity) {
  return guessActivities.has(activity);
}
export function activityFor(kind: string): Activity {
  if (kind === "open") return "discover";
  const found = activities.find(([, item]) => item === kind);
  if (!found) throw Error("Unknown card");
  return found[0];
}
export const discover = {
  ...parsed,
  cards: parsed.cards.map((item) =>
    item.kind === "likely" ? { ...item, choices: likelyChoices } : item
  ),
};
export function playable(activity: Activity): Playable[] {
  if (activity === "date")
    return discover.dates
      .filter((item) => !item.guess)
      .map((item) => ({ ...item, kind: "date", sensitivity: "everyday" }));
  if (activity === "mystery")
    return discover.dates
      .filter((item) => item.guess)
      .map((item) => ({ ...item, kind: "mystery", sensitivity: "everyday" }));
  if (activity === "project")
    return discover.projects.map((item) => ({
      ...item,
      level: "A1",
      kind: "project",
      sensitivity: "everyday" as const,
    }));
  if (activity === "story")
    return discover.stories.map((item) => ({
      ...item,
      level: "A2",
      kind: "story",
      sensitivity: "everyday" as const,
    }));
  if (activity === "truths")
    return discover.truths.map((item) => ({
      ...item,
      level: "A2",
      kind: "truths",
      sensitivity: "everyday" as const,
      guess: true,
    }));
  const kind = activities.find(([id]) => id === activity)?.[1];
  return discover.cards.filter((item) => item.kind === kind);
}
export function lookup(id: string): Playable | null {
  const card = discover.cards.find((item) => item.id === id);
  if (card)
    return {
      ...card,
      choices: card.choices as [string, string][] | undefined,
    };
  const date = discover.dates.find((item) => item.id === id);
  if (date)
    return {
      ...date,
      kind: date.guess ? "mystery" : "date",
      sensitivity: "everyday",
    };
  const project = discover.projects.find((item) => item.id === id);
  if (project)
    return { ...project, level: "A1", kind: "project", sensitivity: "everyday" };
  const story = discover.stories.find((item) => item.id === id);
  if (story)
    return { ...story, level: "A2", kind: "story", sensitivity: "everyday" };
  const truth = discover.truths.find((item) => item.id === id);
  if (truth)
    return {
      ...truth,
      level: "A2",
      kind: "truths",
      sensitivity: "everyday",
      guess: true,
    };
  return null;
}
export function dailyCard(now = new Date()) {
  const pool = discover.cards.filter((item) => item.sensitivity === "everyday");
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const day = Math.floor(
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
      start) /
      86400000
  );
  return pool[((day % pool.length) + pool.length) % pool.length];
}
export function shuffleDeck(
  ids: string[],
  random: () => number = Math.random,
  previous?: string
) {
  const copy = [...ids];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (previous && copy.length > 1 && copy[0] === previous) {
    const j = 1 + Math.floor(random() * (copy.length - 1));
    [copy[0], copy[j]] = [copy[j], copy[0]];
  }
  return copy;
}
export function buildDeck(
  activity: Activity,
  options: {
    includeOptional?: boolean;
    category?: string;
    level?: string;
    saved?: ReadonlySet<string>;
    limit?: number;
    random?: () => number;
    previous?: string;
    only?: string;
  } = {}
) {
  let items = playable(activity).filter(
    (item) => options.includeOptional || item.sensitivity !== "optional"
  );
  if (options.category)
    items = items.filter(
      (item) => "category" in item && item.category === options.category
    );
  if (options.level) items = items.filter((item) => item.level === options.level);
  if (options.saved) items = items.filter((item) => options.saved?.has(item.id));
  if (options.only) items = items.filter((item) => item.id === options.only);
  const ordered =
    activity === "project"
      ? items.map((item) => item.id)
      : shuffleDeck(
          items.map((item) => item.id),
          options.random,
          options.previous
        );
  return ordered.slice(0, options.limit ?? 8);
}
export const imageLimit = 2 * 1024 * 1024;
export function imageFormat(bytes: Uint8Array, mime: string) {
  const type = mime.split(";")[0].trim();
  if (bytes.length < 12 || bytes.length > imageLimit) return null;
  if (
    type === "image/jpeg" &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255
  )
    return type;
  if (
    type === "image/png" &&
    bytes[0] === 137 &&
    bytes[1] === 80 &&
    bytes[2] === 78 &&
    bytes[3] === 71
  )
    return type;
  const ascii = (i: number, n: number) =>
    String.fromCharCode(...bytes.slice(i, i + n));
  if (type === "image/webp" && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP")
    return type;
  return null;
}
