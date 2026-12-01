export type Mode = "ru" | "en" | "both";
export type Translate = (en: string, ru: string) => string;
export const translator =
  (mode: Mode): Translate =>
  (en, ru) =>
    mode === "both" ? en + " / " + ru : mode === "en" ? en : ru;
export const stages = [
  ["Warm-up", "Разминка"],
  ["Word cards", "Словарные карточки"],
  ["Listening", "Аудирование"],
  ["Build a sentence", "Собери фразу"],
  ["Dialogue", "Диалог"],
  ["Discover each other", "Узнаём друг друга"],
  ["Reflection", "Итоги"],
] as const;
export function readDemo(raw: string) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = null;
  }
  return {
    stage:
      Number.isInteger(data?.stage) &&
      data.stage >= 0 &&
      data.stage < stages.length
        ? Number(data.stage)
        : 0,
    completed: data?.completed === true,
    started: data?.started === true,
    mode: (["ru", "en", "both"].includes(data?.mode)
      ? data.mode
      : "ru") as Mode,
    theme: (["light", "dark", "auto"].includes(data?.theme)
      ? data.theme
      : "auto") as "auto" | "light" | "dark",
  };
}
export type Demo = ReturnType<typeof readDemo>;
