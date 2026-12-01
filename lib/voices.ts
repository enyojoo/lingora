/**
 * The small, fixed set of studio voices. One list shared by the audio generator script and the app,
 * so the files that get generated are exactly the voices a person can choose.
 * Two voices per language keeps recording cheap and the choice easy.
 */
export type Lang = "en" | "ru";
export type StudioVoice = {
  /** Stable id: names the folder of generated files and the saved preference. Never rename. */
  id: string;
  lang: Lang;
  /** Azure neural voice that records it. */
  azure: string;
  name: string;
  /** Short label shown next to the name, in English and Russian. */
  note: [string, string];
};

export const studioVoices: Record<Lang, StudioVoice[]> = {
  en: [
    { id: "en-us-jenny", lang: "en", azure: "en-US-JennyNeural", name: "Jenny", note: ["American, woman", "американский, женщина"] },
    { id: "en-gb-ryan", lang: "en", azure: "en-GB-RyanNeural", name: "Ryan", note: ["British, man", "британский, мужчина"] },
  ],
  ru: [
    { id: "ru-svetlana", lang: "ru", azure: "ru-RU-SvetlanaNeural", name: "Svetlana", note: ["woman", "женщина"] },
    { id: "ru-dmitry", lang: "ru", azure: "ru-RU-DmitryNeural", name: "Dmitry", note: ["man", "мужчина"] },
  ],
};

export const allStudioVoices: StudioVoice[] = [...studioVoices.en, ...studioVoices.ru];

/** The voice to use for a language: the saved choice when it is valid, otherwise the first one. */
export function studioVoiceFor(lang: Lang, saved?: string): StudioVoice {
  return studioVoices[lang].find((v) => v.id === saved) ?? studioVoices[lang][0];
}

/**
 * The sentence played when someone tries a voice on the Profile page. Shared with the audio generator
 * so it is recorded in every voice: a phrase with no recording would fall back to the device voice.
 */
export const voiceSamples: Record<Lang, string> = {
  en: "Nice to meet you. How was your day? I would like a cup of tea, please.",
  ru: "Приятно познакомиться. Как прошёл твой день? Я бы хотел чашку чая, пожалуйста.",
};
