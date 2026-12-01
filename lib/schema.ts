import { z } from "zod";

const en = z.string().regex(/[A-Za-z]/);
const ru = z.string().regex(/[А-Яа-яЁё]/);
const pair = z.tuple([en, ru]);
const lesson = z.object({
  id: z.string().regex(/^ru-en-\d{3}$/),
  legacyIndex: z.number().int(),
  month: z.number().int(),
  week: z.number().int(),
  title: en,
  ru,
  goal: en,
  goalRu: ru,
  icon: z.string().min(1),
  words: z.array(z.tuple([z.string().min(1), en, ru])).nonempty(),
  phrases: z.array(pair).nonempty(),
  dialog: z.array(pair).nonempty(),
  game: en,
  gameRu: ru,
  home: en,
  homeRu: ru,
  cards: z.array(z.tuple([en, ru, en])).nonempty(),
  exercise: z.array(z.tuple([en, z.string().min(1)])).nonempty(),
  teacher: en,
  pron: en,
  grammarRu: ru.optional(),
});
export const curriculum = z
  .object({
    version: z.literal(1),
    months: z.array(z.tuple([en, ru, en])).length(6),
    weeks: z.array(pair).length(24),
    milestones: z.array(pair).length(6),
    traditions: z.array(pair).length(9),
    monthOneReflection: z.array(pair).length(5),
    reflection: z.array(pair).length(4),
    skills: z.array(pair).length(4),
    colors: z
      .array(z.tuple([en, ru, z.string().regex(/^#[0-9a-f]{3,6}$/i)]))
      .length(8),
    numbers: z.array(z.tuple([z.number().int(), en])).length(31),
    lessons: z.array(lesson).length(72),
  })
  .refine(
    (course) =>
      course.lessons.every(
        (l, i) =>
          l.legacyIndex === i &&
          l.id === "ru-en-" + String(i + 1).padStart(3, "0") &&
          l.month === Math.floor(i / 12) + 1 &&
          l.week === Math.floor(i / 3) + 1
      ),
    "Lesson identity or course placement changed"
  );
