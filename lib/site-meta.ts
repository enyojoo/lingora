import type { Mode } from "./demo";

/** Share text per language. Used for the page title, description and the link preview card. */
export const siteMeta: Record<Mode, { title: string; description: string; alt: string; locale: string }> = {
  en: {
    title: "Lingora: Language Learning for Couples",
    description:
      "Learn English and Russian together. Guided lessons, playful games, plus love language and personality quizzes to understand each other. A private space for two.",
    alt: "Lingora, a private English and Russian learning space for two",
    locale: "en_US",
  },
  ru: {
    title: "Lingora: изучение языка для пар",
    description:
      "Учите английский и русский вместе. Уроки, игры, а также тесты на языки любви и личность, чтобы лучше понять друг друга. Личное пространство для двоих.",
    alt: "Lingora, личное пространство для двоих, где вы учите английский и русский",
    locale: "ru_RU",
  },
};

export function siteUrl() {
  const set = process.env.LINGORA_SITE_URL;
  if (set) return new URL(set);
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(vercel ? "https://" + vercel : "http://127.0.0.1:3000");
}
