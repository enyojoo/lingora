import assert from "node:assert/strict";
import test from "node:test";
import { siteMeta } from "../lib/site-meta.ts";

test("share text exists in both languages and avoids dashes", () => {
  for (const mode of ["en", "ru"]) {
    const m = siteMeta[mode];
    for (const text of [m.title, m.description, m.alt]) {
      assert.ok(text.length > 10);
      assert.ok(!/[–—]/.test(text), "no em or en dashes");
    }
  }
  assert.notEqual(siteMeta.en.title, siteMeta.ru.title);
  assert.ok(siteMeta.en.description.length <= 200 && siteMeta.ru.description.length <= 200);
});
