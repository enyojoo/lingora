"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { translator, type Mode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { Select } from "../../select";
import {
  defaultPrefs,
  loadVoices,
  qualityLabel,
  rankVoices,
  readPrefs,
  speak,
  stopSpeaking,
  studioAvailable,
  studioConfigured,
  writePrefs,
  type Lang,
  type SpeechPrefs,
} from "../../../lib/speech";
import { studioVoices, voiceSamples as samples } from "../../../lib/voices";
import { Swap } from "../../swap-label";

const noop = () => () => {};

export function AudioSettings({ mode }: { mode: Mode }) {
  const t = translator(mode);
  const client = useSyncExternalStore(noop, () => true, () => false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [prefs, setPrefs] = useState<SpeechPrefs>(() => (typeof window === "undefined" ? defaultPrefs : readPrefs()));
  // Assume studio voices while the manifest is confirmed, so the section does not flash a loading line.
  const [studio, setStudio] = useState<boolean>(studioConfigured);
  const [busy, setBusy] = useState<Lang | null>(null);
  const [problem, setProblem] = useState<Lang | null>(null);
  // Which test is the current one, so an older sample ending late never resets the button of a newer one.
  const run = useRef(0);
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
  async function test(lang: Lang, restart = false) {
    setProblem(null);
    // The same button starts and stops: pressing it while its sample plays stops it.
    if (busy === lang && !restart) {
      run.current++;
      stopSpeaking();
      return setBusy(null);
    }
    const mine = ++run.current;
    setBusy(lang);
    try {
      await speak(samples[lang], lang);
    } catch {
      if (run.current === mine) setProblem(lang);
    }
    if (run.current === mine) setBusy(null);
  }
  if (!client)
    return (
      <section className="panel" id="audio" aria-labelledby="audio-title">
        <h2 id="audio-title">{t("Audio", "Звук")}</h2>
      </section>
    );
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const langs: [Lang, string][] = [
    ["en", "English"],
    ["ru", "Русский"],
  ];
  const quality = { best: t("best", "лучший"), good: t("good", "хороший"), basic: t("basic", "обычный"), novelty: t("novelty", "игровой") };
  return (
    <section className="panel" id="audio" aria-labelledby="audio-title">
      <h2 id="audio-title">{t("Audio", "Звук")}</h2>
      {studio ? (
        <>
          <p>
            {t(
              "Lessons are read aloud by studio voices, the same on every phone, tablet and computer. Choose the voice you like for each language.",
              "Уроки читают студийные голоса, одинаковые на любом телефоне, планшете и компьютере. Выберите голос для каждого языка."
            )}
          </p>
          {langs.map(([lang, name]) => (
            <div className="field" key={lang}>
              <span className="field-label">{name}</span>
              <div className="invite-link">
                <Select
                  label={name}
                  value={prefs.studio[lang] || studioVoices[lang][0].id}
                  onChange={(value) => {
                    update({ ...prefs, studio: { ...prefs.studio, [lang]: value } });
                    // Play the sample in the voice just picked
                    window.setTimeout(() => void test(lang, true), 0);
                  }}
                  options={studioVoices[lang].map((v) => ({ value: v.id, label: v.name + " · " + t(v.note[0], v.note[1]) }))}
                />
                <button type="button" onClick={() => void test(lang)} aria-pressed={busy === lang}>
                  <Icon name="headphones" size={18} /> <Swap on={busy === lang} idle={t("Listen", "Послушать")} active={t("Stop", "Стоп")} />
                </button>
              </div>
              {problem === lang && <small role="alert" className="feedback try">{t("Could not play the sample.", "Не удалось воспроизвести пример.")}</small>}
            </div>
          ))}
        </>
      ) : (
        <>
          <p>
            {t(
              "Lessons read words and phrases aloud with a voice from your device. Pick the voice that sounds most natural to you and listen to a sample.",
              "Уроки читают слова и фразы вслух голосом вашего устройства. Выберите голос, который звучит естественнее всего, и послушайте пример."
            )}
          </p>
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
                        <Icon name="play" size={18} /> <Swap on={busy === lang} idle={t("Test", "Послушать")} active={t("Stop", "Стоп")} />
                      </button>
                    </div>
                  )}
                  {problem === lang && <small role="alert" className="feedback try">{t("Could not play the sample.", "Не удалось воспроизвести пример.")}</small>}
                </div>
              );
            })}
        </>
      )}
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
      {!studio && (
      <details>
        <summary>{t("How to get more natural voices", "Как получить более естественные голоса")}</summary>
        <ul className="steps-list">
          <li>{t("iPhone, iPad and Mac: Settings, Accessibility, Spoken Content, Voices. Download an Enhanced or Premium voice for English and for Russian.", "iPhone, iPad и Mac: Настройки, Универсальный доступ, Устная речь, Голоса. Скачайте голос «Повышенное качество» или «Премиум» для английского и русского.")}</li>
          <li>{t("Windows: use Microsoft Edge, which offers Natural online voices. Add the Russian language pack in Settings, Time and language.", "Windows: используйте Microsoft Edge, в нём есть естественные онлайн-голоса. Добавьте русский язык в Параметры, Время и язык.")}</li>
          <li>{t("Android: use Chrome and install Google text-to-speech voices for both languages in Settings, Accessibility.", "Android: используйте Chrome и установите голоса Google для обоих языков в Настройках, Специальные возможности.")}</li>
        </ul>
      </details>
      )}
    </section>
  );
}
