#!/usr/bin/env node
// Studio-quality audio for every word and phrase in the curriculum, in the app's small set of voices
// (see lib/voices.ts: two Russian, two English).
//
//   node scripts/generate-audio.mjs                       dry run: counts, cost estimate, nothing is sent
//   node scripts/generate-audio.mjs --samples             one short sample per voice, to listen first
//   node scripts/generate-audio.mjs --generate            call Azure and write MP3s to ./audio-out
//   node scripts/generate-audio.mjs --generate --upload   also upload to a public Supabase bucket
//   node scripts/generate-audio.mjs --remote              dry run that counts only what the bucket is missing
//
// With --upload or --remote the script asks the bucket what it already holds, so it also works from a clean
// machine (the GitHub Action in .github/workflows/audio.yml): only new phrases are recorded and uploaded.
// Needs AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in the environment of the person running it; never commit them.
// Files are named by a hash of voice id and text, so running it again only generates what is missing.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { collectStrings } from "./audio-strings.mjs";
import { allStudioVoices } from "../lib/voices.ts";

const args = new Set(process.argv.slice(2));
const out = process.env.AUDIO_OUT || "audio-out";
const ext = "mp3";
const pricePerMillionChars = 16; // approximate Azure neural list price in USD; the free tier usually covers this

// Azure's free tier allows about 20 requests per minute; the default stays just under that.
// Raise it with --rpm=200 (or TTS_REQUESTS_PER_MINUTE) on a paid S0 resource.
const rpmArg = process.argv.find((a) => a.startsWith("--rpm="));
const rpm = Number(rpmArg?.slice(6) || process.env.TTS_REQUESTS_PER_MINUTE || 18);
let nextSlot = 0;
async function slot() {
  const now = Date.now();
  nextSlot = Math.max(nextSlot, now) + 60000 / rpm;
  const wait = nextSlot - 60000 / rpm - now;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}
const fail = async (res) =>
  Object.assign(Error("Azure " + res.status + " " + (await res.text()).slice(0, 120)), {
    status: res.status,
    retryAfter: Number(res.headers.get("retry-after")) || 0,
  });

const audioKey = (voiceId, text) => createHash("sha1").update(voiceId + "|" + text).digest("hex").slice(0, 16);

const remote = args.has("--upload") || args.has("--remote");
const bucketName = "curriculum-audio";
let db = null;
/** File names already in the bucket, per voice folder. Empty when not checking the bucket. */
const inBucket = new Map();
if (remote) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY to check or upload to the bucket");
  const { createClient } = await import("@supabase/supabase-js");
  db = createClient(url, key, { auth: { persistSession: false } });
  if (args.has("--upload")) await db.storage.createBucket(bucketName, { public: true }).catch(() => undefined);
  for (const voice of allStudioVoices) {
    const names = new Set();
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.storage.from(bucketName).list(voice.id, { limit: 1000, offset });
      if (error) {
        if (/not found/i.test(error.message)) break; // bucket does not exist yet
        throw Error("Could not list the bucket: " + error.message);
      }
      for (const f of data) names.add(f.name);
      if (data.length < 1000) break;
    }
    inBucket.set(voice.id, names);
  }
}

const strings = collectStrings();
const todo = [];
for (const voice of allStudioVoices)
  for (const text of strings[voice.lang]) {
    const name = audioKey(voice.id, text) + "." + ext;
    const file = join(out, voice.id, name);
    const local = existsSync(file);
    const stored = inBucket.get(voice.id)?.has(name) ?? false;
    todo.push({ voice, text, name, file, local, stored, have: local || stored });
  }
const missing = todo.filter((x) => !x.have);
const chars = missing.reduce((n, x) => n + x.text.length, 0);
console.log(`Voices: ${allStudioVoices.map((v) => v.name + " (" + v.id + ")").join(", ")}`);
console.log(`Strings: ${strings.en.size} English and ${strings.ru.size} Russian, recorded once per voice`);
console.log(`To generate: ${missing.length} files, ${chars} characters${remote ? " (already in the bucket: " + todo.filter((x) => x.stored).length + ")" : ""}`);
console.log(`Rate: ${rpm} requests per minute, about ${Math.ceil(missing.length / rpm)} minutes for the full set`);
console.log(`Estimated cost: about $${((chars / 1e6) * pricePerMillionChars).toFixed(2)} at list price (the free tier of 500,000 characters a month usually covers it)`);

async function synth(voice, text) {
  const key = process.env.AZURE_SPEECH_KEY, region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) throw Error("Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION");
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const locale = voice.azure.split("-").slice(0, 2).join("-");
  const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": key,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "lingora-audio",
    },
    body: `<speak version="1.0" xml:lang="${locale}"><voice name="${voice.azure}"><prosody rate="-8%">${esc}</prosody></voice></speak>`,
  });
  if (!res.ok) throw await fail(res);
  return Buffer.from(await res.arrayBuffer());
}

if (args.has("--samples")) {
  const lines = {
    ru: "Привет! Приятно познакомиться. Как у тебя дела сегодня?",
    en: "Hello! Nice to meet you. How was your day today?",
  };
  mkdirSync(join(out, "samples"), { recursive: true });
  for (const voice of allStudioVoices) {
    const file = join(out, "samples", `${voice.id}.${ext}`);
    writeFileSync(file, await synth(voice, lines[voice.lang]));
    console.log(file);
  }
  console.log("Listen to these before generating everything.");
  process.exit(0);
}
if (!args.has("--generate")) {
  console.log("Dry run only. Add --generate to call Azure.");
  process.exit(0);
}

for (const voice of allStudioVoices) mkdirSync(join(out, voice.id), { recursive: true });
let done = 0;
const queue = [...missing];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const item = queue.shift();
      for (let attempt = 1; ; attempt++) {
        try {
          await slot();
          writeFileSync(item.file, await synth(item.voice, item.text));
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
const manifest = { version: 2, ext, voices: Object.fromEntries(allStudioVoices.map((v) => [v.id, []])) };
for (const x of todo) manifest.voices[x.voice.id].push(audioKey(x.voice.id, x.text));
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest));
console.log(`Wrote ${done} files and ${out}/manifest.json`);

if (args.has("--upload")) {
  const bucket = db.storage.from(bucketName);
  let uploaded = 0;
  for (const x of todo) {
    if (x.stored) continue; // already there
    const { error } = await bucket.upload(`${x.voice.id}/${x.name}`, readFileSync(x.file), { contentType: "audio/mpeg", upsert: true, cacheControl: "31536000" });
    if (error) throw Error("Upload failed: " + error.message);
    uploaded++;
  }
  // The manifest goes last, so the app never lists a file that is not there yet.
  await bucket.upload("manifest.json", readFileSync(join(out, "manifest.json")), { contentType: "application/json", upsert: true, cacheControl: "300" });
  console.log(`Uploaded ${uploaded} new files and the manifest (${todo.length} in total).`);
  console.log(`Set NEXT_PUBLIC_AUDIO_BASE=${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucketName}`);
}
