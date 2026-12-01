/**
 * Natural-sounding browser speech for English and Russian.
 * Pure helpers (ranking, text preparation) are testable; browser calls are guarded for SSR.
 */
import { studioVoiceFor, type Lang } from "./voices.ts";

export type { Lang };

/** Voices that exist on many systems but sound like novelty or very old synthesizers. */
const novelty = new Set(
  [
    "albert", "bad news", "bahh", "bells", "boing", "bubbles", "cellos", "deranged", "eddy", "flo",
    "fred", "good news", "grandma", "grandpa", "hysterical", "jester", "junior", "kathy", "organ",
    "pipe organ", "princess", "ralph", "reed", "rocko", "sandy", "shelley", "superstar", "trinoids",
    "whisper", "wobble", "zarvox", "bruce", "agnes", "vicki", "victoria",
  ]
);
const good: Record<Lang, string[]> = {
  en: ["samantha", "ava", "allison", "susan", "zoe", "evan", "nathan", "tom", "daniel", "karen", "moira", "tessa", "serena", "oliver", "aria", "jenny", "guy", "libby", "sonia", "ryan"],
  ru: ["milena", "yuri", "katya", "svetlana", "dmitry", "pavel", "irina", "denis", "alena", "tatyana"],
};

export type VoiceLike = { name: string; lang: string; voiceURI: string; localService: boolean };

/** Android and some Samsung voices report three-letter codes such as "rus-RUS" or "eng-USA". */
export function matchesLang(code: string, lang: Lang) {
  const c = code.toLowerCase();
  return c.startsWith(lang) || c.startsWith(lang === "ru" ? "rus" : "eng");
}

export function voiceScore(v: VoiceLike, lang: Lang) {
  const name = v.name.toLowerCase();
  const base = name.replace(/\s*\(.*\)\s*$/, "").trim();
  if (!matchesLang(v.lang, lang)) return -Infinity;
  if (novelty.has(base) || /espeak|compact/.test(name)) return -100;
  let score = 0;
  if (/premium|enhanced|neural|natural|siri|online/.test(name)) score += 100;
  if (/^google/.test(name)) score += 60;
  if (/^microsoft/.test(name)) score += 50;
  if (good[lang].some((g) => base.includes(g))) score += 40;
  if (!v.localService) score += 10;
  if (lang === "en" && /en[-_]us/i.test(v.lang)) score += 5;
  if (lang === "en" && /en[-_]gb/i.test(v.lang)) score += 3;
  return score;
}

/** Best voices first. Novelty voices stay at the end so nothing is hidden entirely. */
export function rankVoices<T extends VoiceLike>(voices: T[], lang: Lang): T[] {
  return voices
    .filter((v) => matchesLang(v.lang, lang))
    .map((v) => ({ v, s: voiceScore(v, lang) }))
    .sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name))
    .map((x) => x.v);
}

export function qualityLabel(v: VoiceLike, lang: Lang): "best" | "good" | "basic" | "novelty" {
  const s = voiceScore(v, lang);
  return s >= 100 ? "best" : s >= 40 ? "good" : s < 0 ? "novelty" : "basic";
}

/**
 * Turns learning text into something a speech engine reads naturally:
 * no placeholders, speaker labels, emoji or slashes; sensible pauses and sentence ends.
 */
export function speechText(raw: string): string {
  let text = raw
    .replace(/^[AB]:\s*/, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[«»"“”]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/\([^)]*\)/g, "")
    .replace(/\s*…\s*|\s*\.{3}\s*/g, ", ")
    .replace(/\s+[/|]\s+/g, ", ")
    .replace(/\s+-\s+/g, ", ")
    .replace(/_{2,}/g, ", ")
    .replace(/\s*,(\s*,)+/g, ",")
    .replace(/\s+,/g, ",")
    .replace(/,(?=\S)/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[,\s]+|[,\s]+$/g, "");
  // Give every phrase a falling ending so short items are not read with a rising "list" tone.
  if (text && !/[.!?]$/.test(text) && text.split(" ").length > 1) text += ".";
  return text;
}

/** Sentence-sized chunks keep prosody natural and avoid long-utterance cut-offs. */
export function speechChunks(text: string): string[] {
  const parts = text.split(/(?<=[.!?])\s+/).map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts : [text];
}

/* ───────────── browser side ───────────── */
/** `voice` is the device voice (fallback); `studio` is the chosen studio voice id per language. */
export type SpeechPrefs = { voice: Record<Lang, string>; studio: Record<Lang, string>; rate: number; slow: number };
const key = "lingora-speech";
export const defaultPrefs: SpeechPrefs = { voice: { en: "", ru: "" }, studio: { en: "", ru: "" }, rate: 0.92, slow: 0.62 };
const defaults = defaultPrefs;

export function readPrefs(): SpeechPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "{}");
    return {
      voice: { en: String(raw.voice?.en ?? ""), ru: String(raw.voice?.ru ?? "") },
      studio: { en: studioVoiceFor("en", raw.studio?.en).id, ru: studioVoiceFor("ru", raw.studio?.ru).id },
      rate: Math.min(1.3, Math.max(0.6, Number(raw.rate) || defaults.rate)),
      slow: Math.min(0.9, Math.max(0.4, Number(raw.slow) || defaults.slow)),
    };
  } catch {
    return defaults;
  }
}
export function writePrefs(prefs: SpeechPrefs) {
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    /* private mode */
  }
}

let cached: SpeechSynthesisVoice[] | null = null;
/** Voices load asynchronously on most browsers; wait briefly for them. */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !window.speechSynthesis) return Promise.resolve([]);
  if (cached?.length) return Promise.resolve(cached);
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const done = () => {
      cached = synth.getVoices();
      resolve(cached);
    };
    if (synth.getVoices().length) return done();
    const timer = setTimeout(done, 1500);
    synth.addEventListener(
      "voiceschanged",
      () => {
        clearTimeout(timer);
        done();
      },
      { once: true }
    );
  });
}

export async function pickVoice(lang: Lang): Promise<SpeechSynthesisVoice | null> {
  const voices = await loadVoices();
  const wanted = readPrefs().voice[lang];
  const chosen = voices.find((v) => v.voiceURI === wanted && matchesLang(v.lang, lang));
  if (chosen) return chosen;
  const ranked = rankVoices(voices, lang);
  return ranked.length && voiceScore(ranked[0], lang) > -100 ? ranked[0] : (ranked[0] ?? null);
}

/* ───────────── studio voices (pre-generated audio) ───────────── */
/**
 * Base URL of the generated audio and its manifest. NEXT_PUBLIC_AUDIO_BASE wins; otherwise it is the
 * public curriculum-audio bucket of the project's own Supabase, so nothing extra has to be configured.
 */
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const studioBase = (
  process.env.NEXT_PUBLIC_AUDIO_BASE || (supabaseUrl ? supabaseUrl + "/storage/v1/object/public/curriculum-audio" : "")
).replace(/\/$/, "");
/** True when a studio location is known, so screens can assume studio voices while the manifest loads. */
export const studioConfigured = Boolean(studioBase);

/** Same key the generator script writes: sha-1 of "voiceId|prepared text", first 16 hex characters. */
export async function audioKey(voiceId: string, prepared: string) {
  const bytes = new TextEncoder().encode(voiceId + "|" + prepared);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

export type Manifest = { ext: "mp3" | "wav"; voices: Map<string, Set<string>> };
/** Reads manifest.json: `{ version: 2, ext, voices: { "<voice id>": ["<key>", ...] } }`. Anything else is "no studio audio". */
export function parseManifest(json: unknown): Manifest | null {
  const m = json as { version?: number; ext?: string; voices?: Record<string, unknown> } | null;
  if (!m || m.version !== 2 || !m.voices || typeof m.voices !== "object") return null;
  const voices = new Map<string, Set<string>>();
  for (const [id, keys] of Object.entries(m.voices)) if (Array.isArray(keys)) voices.set(id, new Set(keys.map(String)));
  return { ext: m.ext === "wav" ? "wav" : "mp3", voices };
}

let manifest: Promise<Manifest | null> | null = null;
function loadManifest() {
  if (!studioBase) return Promise.resolve(null);
  manifest ??= fetch(studioBase + "/manifest.json")
    .then((r) => (r.ok ? r.json() : null))
    .then(parseManifest)
    .catch(() => null);
  return manifest;
}
/** True when pre-generated voices are available for lessons. */
export async function studioAvailable() {
  return (await loadManifest()) !== null;
}

/** Studio files are recorded at a natural pace; map the device speed settings onto playback speed. */
export function studioRate(prefs: SpeechPrefs, slow: boolean) {
  return slow ? Math.min(1, Math.max(0.5, prefs.slow + 0.08)) : Math.min(1.25, Math.max(0.75, prefs.rate / 0.92));
}

let current: HTMLAudioElement | null = null;
async function playStudio(prepared: string, lang: Lang, slow: boolean): Promise<boolean> {
  const known = await loadManifest();
  if (!known) return false;
  const prefs = readPrefs();
  const voice = studioVoiceFor(lang, prefs.studio[lang]);
  const key = await audioKey(voice.id, prepared);
  if (!known.voices.get(voice.id)?.has(key)) return false;
  const audio = new Audio(`${studioBase}/${voice.id}/${key}.${known.ext}`);
  audio.playbackRate = studioRate(prefs, slow);
  current = audio;
  await new Promise<void>((resolve, reject) => {
    audio.onended = () => resolve();
    audio.onpause = () => resolve();
    audio.onerror = () => reject(Error("studio audio failed"));
    audio.play().catch(reject);
  });
  return true;
}

/** Speaks a phrase. Resolves when finished or stopped; rejects when no speech is possible. */
export async function speak(text: string, lang: Lang, slow = false): Promise<void> {
  const prepared = speechText(text);
  if (!prepared) return;
  stopSpeaking();
  try {
    if (await playStudio(prepared, lang, slow)) return;
  } catch {
    /* fall back to the device voice */
  }
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  if (!synth || !window.SpeechSynthesisUtterance) throw Error("unsupported");
  const voice = await pickVoice(lang);
  if (!voice) throw Error("no voice");
  const prefs = readPrefs();
  synth.cancel();
  await new Promise<void>((resolve, reject) => {
    const chunks = speechChunks(prepared);
    chunks.forEach((chunk, i) => {
      const u = new SpeechSynthesisUtterance(chunk);
      u.voice = voice;
      u.lang = voice.lang || (lang === "en" ? "en-US" : "ru-RU");
      u.rate = slow ? prefs.slow : prefs.rate;
      u.pitch = 1;
      u.onerror = (e) => (["canceled", "interrupted"].includes(e.error) ? resolve() : reject(Error(e.error)));
      if (i === chunks.length - 1) u.onend = () => resolve();
      synth.speak(u);
    });
  });
}
export function stopSpeaking() {
  if (typeof window === "undefined") return;
  window.speechSynthesis?.cancel();
  current?.pause();
  current = null;
}
