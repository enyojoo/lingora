#!/usr/bin/env node
// Studio-quality audio for every word and phrase in the curriculum.
//
//   node scripts/generate-audio.mjs                       dry run: counts, cost estimate, nothing is sent
//   node scripts/generate-audio.mjs --generate            call the provider and write MP3s to ./audio-out
//   node scripts/generate-audio.mjs --generate --upload   also upload to a public Supabase bucket
//
// Provider keys come from the environment of the person running it; never commit them:
//   TTS_PROVIDER=azure   AZURE_SPEECH_KEY, AZURE_SPEECH_REGION      (ru-RU-SvetlanaNeural, en-US-JennyNeural)
//   TTS_PROVIDER=google  GOOGLE_TTS_API_KEY                          (ru-RU-Wavenet-C, en-US-Neural2-F)
//   TTS_PROVIDER=openai  OPENAI_API_KEY                              (nova, one voice for both languages)
//   TTS_PROVIDER=piper   PIPER_MODEL_RU, PIPER_MODEL_EN (paths to .onnx voices; optional PIPER_BIN)
//                        free, open source, runs offline on your own computer (writes WAV files)
//
// Hear a few Russian and English lines first, spending almost nothing:
//   node scripts/generate-audio.mjs --samples
// Override voices with TTS_VOICE_RU / TTS_VOICE_EN. Files are named by a hash of language and text,
// so running it again only generates what is missing.
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { readFileSync as read } from "node:fs";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { collectStrings } from "./audio-strings.mjs";

const args = new Set(process.argv.slice(2));
const provider = process.env.TTS_PROVIDER || "azure";
const out = process.env.AUDIO_OUT || "audio-out";
const voices = {
  azure: { ru: process.env.TTS_VOICE_RU || "ru-RU-SvetlanaNeural", en: process.env.TTS_VOICE_EN || "en-US-JennyNeural" },
  google: { ru: process.env.TTS_VOICE_RU || "ru-RU-Wavenet-C", en: process.env.TTS_VOICE_EN || "en-US-Neural2-F" },
  openai: { ru: process.env.TTS_VOICE_RU || "nova", en: process.env.TTS_VOICE_EN || "nova" },
};
// Approximate list prices in USD per million characters. Check current pricing before relying on them.
const price = { azure: 16, google: 16, openai: 30, piper: 0 };
const ext = provider === "piper" ? "wav" : "mp3";

// Azure's free tier allows about 20 requests per minute; the default stays just under that.
// Raise it with --rpm=200 (or TTS_REQUESTS_PER_MINUTE) on a paid S0 resource.
const rpmArg = process.argv.find((a) => a.startsWith("--rpm="));
const rpm = Number(rpmArg?.slice(6) || process.env.TTS_REQUESTS_PER_MINUTE || (provider === "azure" ? 18 : 120));
let nextSlot = 0;
async function slot() {
  const now = Date.now();
  nextSlot = Math.max(nextSlot, now) + 60000 / rpm;
  const wait = nextSlot - 60000 / rpm - now;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}
const fail = async (res, name) =>
  Object.assign(Error(name + " " + res.status + " " + (await res.text()).slice(0, 120)), {
    status: res.status,
    retryAfter: Number(res.headers.get("retry-after")) || 0,
  });

const audioKey = (lang, text) => createHash("sha1").update(lang + "|" + text).digest("hex").slice(0, 16);

const strings = collectStrings();
const todo = [];
for (const lang of ["en", "ru"])
  for (const text of strings[lang]) {
    const file = join(out, lang, audioKey(lang, text) + "." + ext);
    todo.push({ lang, text, file, have: existsSync(file) });
  }
const missing = todo.filter((x) => !x.have);
const chars = missing.reduce((n, x) => n + x.text.length, 0);
console.log(`Strings: ${todo.length} (${todo.filter((x) => x.lang === "en").length} English, ${todo.filter((x) => x.lang === "ru").length} Russian)`);
console.log(`To generate: ${missing.length} strings, ${chars} characters with provider "${provider}"`);
console.log(`Rate: ${rpm} requests per minute, about ${Math.ceil(missing.length / rpm)} minutes for the full set`);
console.log(`Estimated cost: about $${((chars / 1e6) * (price[provider] ?? 16)).toFixed(2)} at list price (free tiers often cover this)`);
if (args.has("--samples")) {
  const lines = {
    ru: ["Привет!", "Приятно познакомиться.", "Как у тебя дела сегодня?", "Я горжусь тобой.", "Давай вместе приготовим ужин.", "Спасибо тебе за всё, что ты делаешь."],
    en: ["Hello!", "Nice to meet you.", "How was your day?", "I am proud of you.", "Let's cook dinner together.", "Thank you for everything you do."],
  };
  mkdirSync(join(out, "samples"), { recursive: true });
  for (const lang of ["ru", "en"])
    for (const [i, text] of lines[lang].entries()) {
      const file = join(out, "samples", `${lang}-${i + 1}.${ext}`);
      writeFileSync(file, await synth(lang, text));
      console.log(file + "  " + text);
    }
  console.log("Listen to these before generating everything.");
  process.exit(0);
}
if (!args.has("--generate")) {
  console.log("Dry run only. Add --generate to call the provider.");
  process.exit(0);
}

async function synth(lang, text) {
  if (provider === "azure") {
    const key = process.env.AZURE_SPEECH_KEY, region = process.env.AZURE_SPEECH_REGION;
    if (!key || !region) throw Error("Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION");
    const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "lingora-audio",
      },
      body: `<speak version="1.0" xml:lang="${lang === "ru" ? "ru-RU" : "en-US"}"><voice name="${voices.azure[lang]}"><prosody rate="-8%">${esc}</prosody></voice></speak>`,
    });
    if (!res.ok) throw await fail(res, "Azure");
    return Buffer.from(await res.arrayBuffer());
  }
  if (provider === "google") {
    const key = process.env.GOOGLE_TTS_API_KEY;
    if (!key) throw Error("Set GOOGLE_TTS_API_KEY");
    const res = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize?key=" + key, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: lang === "ru" ? "ru-RU" : "en-US", name: voices.google[lang] },
        audioConfig: { audioEncoding: "MP3", speakingRate: 0.92 },
      }),
    });
    if (!res.ok) throw await fail(res, "Google");
    return Buffer.from((await res.json()).audioContent, "base64");
  }
  if (provider === "openai") {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw Error("Set OPENAI_API_KEY");
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "tts-1-hd", voice: voices.openai[lang], input: text, response_format: "mp3", speed: 0.95 }),
    });
    if (!res.ok) throw await fail(res, "OpenAI");
    return Buffer.from(await res.arrayBuffer());
  }
  if (provider === "piper") {
    const model = lang === "ru" ? process.env.PIPER_MODEL_RU : process.env.PIPER_MODEL_EN;
    if (!model) throw Error("Set PIPER_MODEL_" + lang.toUpperCase() + " to the path of a Piper .onnx voice");
    const tmp = join(tmpdir(), "lingora-piper-" + process.pid + "-" + Math.random().toString(36).slice(2) + ".wav");
    await new Promise((resolve, reject) => {
      const child = spawn(process.env.PIPER_BIN || "piper", ["--model", model, "--output_file", tmp, "--length_scale", "1.08"]);
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(Error("piper exited with " + code))));
      child.stdin.end(text);
    });
    return read(tmp);
  }
  throw Error("Unknown TTS_PROVIDER " + provider);
}

for (const lang of ["en", "ru"]) mkdirSync(join(out, lang), { recursive: true });
let done = 0;
const queue = [...missing];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const item = queue.shift();
      for (let attempt = 1; ; attempt++) {
        try {
          await slot();
          writeFileSync(item.file, await synth(item.lang, item.text));
          break;
        } catch (error) {
          const retryable = !error.status || error.status === 429 || error.status >= 500;
          if (!retryable || attempt >= 6) throw error;
          // Respect Retry-After on rate limits; otherwise back off gently.
          await new Promise((r) => setTimeout(r, (error.retryAfter || 2 ** attempt) * 1000));
        }
      }
      if (++done % 50 === 0) console.log(`${done}/${missing.length}`);
    }
  })
);
const manifest = { version: 1, provider, ext, voices: voices[provider] ?? {}, en: [], ru: [] };
for (const x of todo) manifest[x.lang].push(audioKey(x.lang, x.text));
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest));
console.log(`Wrote ${done} files and ${out}/manifest.json`);

if (args.has("--upload")) {
  const { createClient } = await import("@supabase/supabase-js");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY to upload");
  const db = createClient(url, key, { auth: { persistSession: false } });
  await db.storage.createBucket("curriculum-audio", { public: true }).catch(() => undefined);
  const bucket = db.storage.from("curriculum-audio");
  for (const x of todo) {
    const { error } = await bucket.upload(`${x.lang}/${audioKey(x.lang, x.text)}.${ext}`, readFileSync(x.file), { contentType: ext === "wav" ? "audio/wav" : "audio/mpeg", upsert: true, cacheControl: "31536000" });
    if (error) throw Error("Upload failed: " + error.message);
  }
  await bucket.upload("manifest.json", readFileSync(join(out, "manifest.json")), { contentType: "application/json", upsert: true, cacheControl: "300" });
  console.log(`Uploaded. Set NEXT_PUBLIC_AUDIO_BASE=${url}/storage/v1/object/public/curriculum-audio`);
}
