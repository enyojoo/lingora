"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { translator, type Mode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { Select } from "../../select";
import {
  loadVoices,
  qualityLabel,
  rankVoices,
  readPrefs,
  speak,
  stopSpeaking,
  studioAvailable,
  writePrefs,
  type Lang,
  type SpeechPrefs,
} from "../../../lib/speech";

const samples: Record<Lang, string> = {
  en: "Nice to meet you. How was your day? I would like a cup of tea, please.",
  ru: "Приятно познакомиться. Как прошёл твой день? Я бы хотел чашку чая, пожалуйста.",
};
const noop = () => () => {};

export function AudioSettings({ mode }: { mode: Mode }) {
  const t = translator(mode);
  const client = useSyncExternalStore(noop, () => true, () => false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [prefs, setPrefs] = useState<SpeechPrefs>(() => (typeof window === "undefined" ? { voice: { en: "", ru: "" }, rate: 0.92, slow: 0.62 } : readPrefs()));
  const [studio, setStudio] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<Lang | null>(null);
  const [problem, setProblem] = useState<Lang | null>(null);
  useEffect(() => {
    let live = true;
    void loadVoices().then((v) => live && setVoices(v));
    void studioAvailable().then((ok) => live && setStudio(ok));
    return () => {
      live = false;
      stopSpeaking();
    };
  }, []);
  function update(next: SpeechPrefs) {
    setPrefs(next);
    writePrefs(next);
  }
  async function test(lang: Lang) {
    setProblem(null);
    if (busy === lang) {
      stopSpeaking();
      return setBusy(null);
    }
    setBusy(lang);
    try {
      await speak(samples[lang], lang);
    } catch {
      setProblem(lang);
    }
    setBusy(null);
  }
  if (!client) return <section className="panel" id="audio" aria-busy="true" />;
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const langs: [Lang, string][] = [
    ["en", "English"],
    ["ru", "Русский"],
  ];
  const quality = { best: t("best", "лучший"), good: t("good", "хороший"), basic: t("basic", "обычный"), novelty: t("novelty", "игровой") };
  return (
    <section className="panel" id="audio" aria-labelledby="audio-title">
      <h2 id="audio-title">{t("Audio", "Звук")}</h2>
      <p>
        {t(
          "Lessons read words and phrases aloud with a voice from your device. Pick the voice that sounds most natural to you and listen to a sample.",
          "Уроки читают слова и фразы вслух голосом вашего устройства. Выберите голос, который звучит естественнее всего, и послушайте пример."
        )}
      </p>
      {studio !== null && (
        <p className={"feedback " + (studio ? "good" : "try")}>
          {studio
            ? t("Studio voices are on for lessons. The settings below apply to anything else.", "Для уроков включены студийные голоса. Настройки ниже действуют для остального.")
            : t("Lessons use your device's voices. Studio voices are not set up yet.", "Уроки используют голоса вашего устройства. Студийные голоса пока не настроены.")}
        </p>
      )}
      {!supported && <p className="feedback try">{t("This browser cannot play speech.", "Этот браузер не умеет воспроизводить речь.")}</p>}
      {supported &&
        langs.map(([lang, name]) => {
          const ranked = rankVoices(voices, lang);
          const best = ranked[0];
          return (
            <div className="field" key={lang}>
              <span className="field-label">{name}</span>
              {ranked.length === 0 ? (
                <p className="hint" style={{ textAlign: "left" }}>
                  {lang === "ru"
                    ? t("No Russian voice found on this device. See the tips below to add one.", "На этом устройстве нет русского голоса. Подсказки ниже помогут добавить его.")
                    : t("No English voice found on this device. See the tips below to add one.", "На этом устройстве нет английского голоса. Подсказки ниже помогут добавить его.")}
                </p>
              ) : (
                <div className="invite-link">
                  <Select
                    label={name}
                    value={prefs.voice[lang]}
                    onChange={(value) => update({ ...prefs, voice: { ...prefs.voice, [lang]: value } })}
                    options={[
                      { value: "", label: t("Automatic", "Автоматически") + " · " + best.name },
                      ...ranked.map((v) => ({
                        value: v.voiceURI,
                        label: v.name + " · " + v.lang + " · " + quality[qualityLabel(v, lang)],
                      })),
                    ]}
                  />
                  <button type="button" onClick={() => void test(lang)} aria-pressed={busy === lang}>
                    <Icon name="play" size={18} /> {busy === lang ? t("Stop", "Стоп") : t("Test", "Послушать")}
                  </button>
                </div>
              )}
              {problem === lang && <small role="alert" className="feedback try">{t("Could not play the sample.", "Не удалось воспроизвести пример.")}</small>}
            </div>
          );
        })}
      <div className="field">
        <span className="field-label">{t("Speed", "Скорость")}</span>
        <Select
          label={t("Speed", "Скорость")}
          value={String(prefs.rate)}
          onChange={(value) => update({ ...prefs, rate: Number(value) })}
          options={[
            { value: "0.8", label: t("Calm", "Спокойная") },
            { value: "0.92", label: t("Natural (recommended)", "Естественная (рекомендуется)") },
            { value: "1.05", label: t("Brisk", "Быстрая") },
          ]}
        />
      </div>
      <div className="field">
        <span className="field-label">{t("“Slow” button speed", "Скорость кнопки «Медленно»")}</span>
        <Select
          label={t("Slow button speed", "Скорость кнопки «Медленно»")}
          value={String(prefs.slow)}
          onChange={(value) => update({ ...prefs, slow: Number(value) })}
          options={[
            { value: "0.5", label: t("Very slow", "Очень медленно") },
            { value: "0.62", label: t("Slow (recommended)", "Медленно (рекомендуется)") },
            { value: "0.75", label: t("A little slower", "Чуть медленнее") },
          ]}
        />
      </div>
      <p className="hint" style={{ textAlign: "left" }}>{t("Saved on this device only.", "Сохраняется только на этом устройстве.")}</p>
      <details>
        <summary>{t("How to get more natural voices", "Как получить более естественные голоса")}</summary>
        <ul className="steps-list">
          <li>{t("iPhone, iPad and Mac: Settings, Accessibility, Spoken Content, Voices. Download an Enhanced or Premium voice for English and for Russian.", "iPhone, iPad и Mac: Настройки, Универсальный доступ, Устная речь, Голоса. Скачайте голос «Повышенное качество» или «Премиум» для английского и русского.")}</li>
          <li>{t("Windows: use Microsoft Edge, which offers Natural online voices. Add the Russian language pack in Settings, Time and language.", "Windows: используйте Microsoft Edge, в нём есть естественные онлайн-голоса. Добавьте русский язык в Параметры, Время и язык.")}</li>
          <li>{t("Android: use Chrome and install Google text-to-speech voices for both languages in Settings, Accessibility.", "Android: используйте Chrome и установите голоса Google для обоих языков в Настройках, Специальные возможности.")}</li>
        </ul>
      </details>
    </section>
  );
}
