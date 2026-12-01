#!/usr/bin/env node
// Checks that the environment variables Lingora needs are set. Never prints their values.
//
//   npm run env:check                 what the app needs to run (local or hosted)
//   npm run env:check -- production   also checks values that must be production-ready (for Vercel)
//   npm run env:check -- audio        what generating the studio voices needs (run on your own computer)
const target = process.argv[2] || "app";
const env = process.env;
const problems = [];
const lines = [];

function row(name, needed, note, check) {
  const value = env[name];
  const set = value !== undefined && value !== "";
  let state = set ? "set" : needed ? "MISSING" : "not set";
  if (set && check) {
    const complaint = check(value);
    if (complaint) {
      state = "CHECK";
      problems.push(name + ": " + complaint);
    }
  }
  if (!set && needed) problems.push(name + ": missing. " + note);
  lines.push(`${state.padEnd(8)} ${name.padEnd(36)} ${note}`);
}

const isUrl = (v) => {
  try {
    return Boolean(new URL(v));
  } catch {
    return false;
  }
};
const production = target === "production";

if (["app", "production"].includes(target)) {
  row("NEXT_PUBLIC_SUPABASE_URL", true, "Supabase project URL (Settings, API)", (v) =>
    !isUrl(v) ? "not a URL" : production && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(v) ? "expected https://<ref>.supabase.co" : ""
  );
  row("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", true, "publishable (anon) key, safe for the browser");
  row("LINGORA_SITE_URL", true, "public origin used in invitation links", (v) =>
    !isUrl(v) ? "not a URL" : production && !/^https:\/\//.test(v) ? "must be the live https URL in production" : production && /localhost|127\.0\.0\.1/.test(v) ? "points at localhost" : ""
  );
  row("SUPABASE_SECRET_KEY", false, "server only, recommended: lets removing a partner also delete their stored files", (v) =>
    env.NEXT_PUBLIC_SUPABASE_SECRET_KEY ? "never expose it with a NEXT_PUBLIC_ prefix" : v.startsWith("sb_publishable") ? "this looks like the publishable key" : ""
  );
  row("NEXT_PUBLIC_AUDIO_BASE", false, "studio voices; empty means device voices", (v) => (!isUrl(v) ? "not a URL" : v.endsWith("/") ? "remove the trailing slash" : ""));
  if (env.NEXT_PUBLIC_SUPABASE_SECRET_KEY) problems.push("NEXT_PUBLIC_SUPABASE_SECRET_KEY must not exist: it would publish the secret key");
}

if (target === "audio") {
  const provider = env.TTS_PROVIDER || "azure";
  lines.push("provider: " + provider);
  if (provider === "azure") {
    row("AZURE_SPEECH_KEY", true, "Azure Speech resource key (Keys and Endpoint)");
    row("AZURE_SPEECH_REGION", true, "for example westeurope", (v) => (/^[a-z0-9]+$/i.test(v) ? "" : "region id only, like westeurope"));
  } else if (provider === "google") row("GOOGLE_TTS_API_KEY", true, "Google Cloud Text-to-Speech API key");
  else if (provider === "openai") row("OPENAI_API_KEY", true, "OpenAI API key");
  else if (provider === "piper") {
    row("PIPER_MODEL_RU", true, "path to a Russian Piper .onnx voice");
    row("PIPER_MODEL_EN", true, "path to an English Piper .onnx voice");
  }
  row("TTS_VOICE_RU", false, "optional voice override (default ru-RU-SvetlanaNeural)");
  row("TTS_VOICE_EN", false, "optional voice override (default en-US-JennyNeural)");
  row("NEXT_PUBLIC_SUPABASE_URL", false, "needed only with --upload");
  row("SUPABASE_SECRET_KEY", false, "needed only with --upload");
}

console.log(lines.join("\n"));
if (problems.length) {
  console.error("\nProblems:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log("\nOK");
