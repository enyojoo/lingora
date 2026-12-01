import assert from "node:assert/strict";
import test from "node:test";
import { modeFromAcceptLanguage } from "../lib/locale.ts";
import { toMode, translator } from "../lib/demo.ts";

test("interface mode follows Accept-Language", () => {
  assert.equal(modeFromAcceptLanguage("en-US,en;q=0.9"), "en");
  // Visitors who accept both get their most preferred one, never a mix.
  assert.equal(modeFromAcceptLanguage("ru-RU,ru;q=0.9,en;q=0.8"), "ru");
  assert.equal(modeFromAcceptLanguage("en;q=0.5,ru;q=0.9"), "ru");
  assert.equal(modeFromAcceptLanguage(null), "en");
  assert.equal(modeFromAcceptLanguage("fr-FR,fr;q=0.9"), "en");
});

test("the interface shows one language at a time", () => {
  assert.equal(translator("en")("Learn a language.", "Учите язык."), "Learn a language.");
  assert.equal(translator("ru")("Learn a language.", "Учите язык."), "Учите язык.");
  assert.equal(toMode("both"), "en"); // legacy profiles
  assert.equal(toMode("ru"), "ru");
});