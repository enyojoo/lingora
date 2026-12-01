export type Mode = "ru" | "en";
/** Interface language. Older profiles may still hold "both"; they are shown in English. */
export const toMode = (value: unknown): Mode => (value === "ru" ? "ru" : "en");
export type Translate = (en: string, ru: string) => string;
export const translator =
  (mode: Mode): Translate =>
  (en, ru) =>
    mode === "en" ? en : ru;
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
    mode: (["ru", "en"].includes(data?.mode)
      ? data.mode
      : "ru") as Mode,
    theme: (["light", "dark", "auto"].includes(data?.theme)
      ? data.theme
      : "auto") as "auto" | "light" | "dark",
  };
}
export type Demo = ReturnType<typeof readDemo>;
