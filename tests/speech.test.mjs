import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { audioKey, matchesLang, parseManifest, rankVoices, speechChunks, speechText, qualityLabel, studioRate, defaultPrefs } from "../lib/speech.ts";
import { allStudioVoices, studioVoiceFor, studioVoices } from "../lib/voices.ts";

const v = (name, lang, local = true) => ({ name, lang, voiceURI: name, localService: local });

test("speech text drops placeholders, speaker labels, emoji and slashes", () => {
  assert.equal(speechText("A: Nice to meet you"), "Nice to meet you.");
  assert.equal(speechText("My name is …"), "My name is.");
  assert.equal(speechText("I am … / I’m …"), "I am, I'm.");
  assert.equal(speechText("😊 Guess the feeling."), "Guess the feeling.");
  assert.equal(speechText("Меня зовут …"), "Меня зовут.");
  assert.equal(speechText("Я устал / устала."), "Я устал, устала.");
  assert.equal(speechText("Моя мечта - путешествовать"), "Моя мечта, путешествовать.");
  assert.equal(speechText("Привет"), "Привет");
  assert.equal(speechText("Please (polite)"), "Please");
});

test("long text is split into sentence chunks", () => {
  assert.deepEqual(speechChunks("Hello there. How are you? Fine!"), ["Hello there.", "How are you?", "Fine!"]);
  assert.deepEqual(speechChunks("Привет"), ["Привет"]);
});

test("voice ranking prefers natural voices and buries novelty voices", () => {
  const voices = [
    v("Bad News", "en-US"), v("Fred", "en-US"), v("Samantha", "en-US"), v("Ava (Premium)", "en-US"),
    v("Google US English", "en-US", false), v("Whisper", "en-US"), v("Daniel", "en-GB"), v("Milena", "ru-RU"),
    v("Yuri (Enhanced)", "ru-RU"), v("Microsoft Svetlana Online (Natural)", "ru-RU", false),
  ];
  const en = rankVoices(voices, "en").map((x) => x.name);
  assert.equal(en[0], "Ava (Premium)");
  assert.ok(en.indexOf("Samantha") < en.indexOf("Fred"));
  assert.ok(en.indexOf("Daniel") < en.indexOf("Bad News"));
  assert.deepEqual(en.slice(-3).sort(), ["Bad News", "Fred", "Whisper"]);
  const ru = rankVoices(voices, "ru").map((x) => x.name);
  assert.ok(ru.indexOf("Yuri (Enhanced)") < ru.indexOf("Milena"));
  assert.ok(!rankVoices(voices, "ru").some((x) => x.lang.startsWith("en")));
  assert.equal(qualityLabel(v("Ava (Premium)", "en-US"), "en"), "best");
  assert.equal(qualityLabel(v("Samantha", "en-US"), "en"), "good");
  assert.equal(qualityLabel(v("Fred", "en-US"), "en"), "novelty");
});

test("studio audio keys match the generator script", async () => {
  for (const [voice, text] of [["ru-svetlana", "Привет."], ["en-gb-ryan", "Nice to meet you."]])
    assert.equal(await audioKey(voice, text), createHash("sha1").update(voice + "|" + text).digest("hex").slice(0, 16));
  // The same words in two voices are different files
  assert.notEqual(await audioKey("ru-svetlana", "Привет."), await audioKey("ru-dmitry", "Привет."));
});

test("the studio catalog is small: two voices per language, unique ids, valid Azure names", () => {
  assert.equal(studioVoices.ru.length, 2);
  assert.equal(studioVoices.en.length, 2);
  assert.equal(new Set(allStudioVoices.map((v) => v.id)).size, 4);
  assert.deepEqual(studioVoices.en.map((v) => v.azure.slice(0, 5)), ["en-US", "en-GB"]);
  for (const v of studioVoices.ru) assert.match(v.azure, /^ru-RU-\w+Neural$/);
  assert.equal(studioVoiceFor("ru", "ru-dmitry").id, "ru-dmitry");
  assert.equal(studioVoiceFor("ru", "bogus").id, "ru-svetlana");
  assert.equal(studioVoiceFor("en", "ru-dmitry").id, "en-us-jenny", "a voice of another language is never used");
});

test("manifest parsing accepts only the current format", () => {
  const m = parseManifest({ version: 2, ext: "mp3", voices: { "ru-svetlana": ["a", "b"], "en-us-jenny": ["c"] } });
  assert.ok(m && m.voices.get("ru-svetlana").has("b") && m.ext === "mp3");
  assert.equal(parseManifest({ version: 1, en: [], ru: [] }), null);
  assert.equal(parseManifest(null), null);
});

test("studio playback speed follows the speed settings", () => {
  assert.equal(studioRate(defaultPrefs, false), 1);
  assert.ok(studioRate({ ...defaultPrefs, rate: 1.05 }, false) > 1);
  assert.ok(studioRate(defaultPrefs, true) < 0.8);
});

test("language matching handles three-letter Android codes", () => {
  assert.ok(matchesLang("rus-RUS", "ru") && matchesLang("ru_RU", "ru") && matchesLang("eng-USA", "en"));
  assert.ok(!matchesLang("en-US", "ru"));
});
