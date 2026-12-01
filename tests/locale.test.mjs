import assert from "node:assert/strict";
import test from "node:test";
import { modeFromAcceptLanguage } from "../lib/locale.ts";
import { translator } from "../lib/demo.ts";

test("interface mode follows Accept-Language", () => {
  assert.equal(modeFromAcceptLanguage("en-US,en;q=0.9"), "en");
  assert.equal(modeFromAcceptLanguage("ru-RU,ru;q=0.9,en;q=0.8"), "both");
  assert.equal(modeFromAcceptLanguage("ru,en;q=0.5"), "both");
  assert.equal(modeFromAcceptLanguage(null), "ru");
  assert.equal(modeFromAcceptLanguage("fr-FR,fr;q=0.9"), "ru");
});

test("bilingual strings join per phrase not across newlines", () => {
  const t = translator("both");
  assert.equal(t("Learn a language.", "Учите язык."), "Learn a language. / Учите язык.");
  assert.equal(
    t("Discover each other.", "Узнавайте друг друга."),
    "Discover each other. / Узнавайте друг друга."
  );
});