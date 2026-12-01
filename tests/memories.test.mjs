import assert from "node:assert/strict";
import test from "node:test";
import { sortEntries, filterEntries, groupByMonth, monthLabel, dayLabel, dayBadge, onThisDay, galleryLayout, chosenDay, photosOf, voiceOf, visualsOf, videoTypeOf, refusalText } from "../lib/memories.ts";
import { fitWithin } from "../lib/image-resize.ts";

const e = (id, day, over = {}) => ({ id, owner_id: "me", title: id, body: "", shared: false, happened_on: day, created_at: day + "T10:00:00Z", files: [], ...over });

test("the newest day comes first, and within a day the one saved last", () => {
  const sorted = sortEntries([e("a", "2026-12-01"), e("b", "2026-12-05", { created_at: "2026-12-05T08:00:00Z" }), e("c", "2026-12-05", { created_at: "2026-12-05T20:00:00Z" }), e("d", "2025-06-01")]);
  assert.deepEqual(sorted.map((x) => x.id), ["c", "b", "a", "d"]);
});

test("filters: everything, mine, from my partner, only me", () => {
  const list = [e("1", "2026-12-01"), e("2", "2026-12-01", { shared: true }), e("3", "2026-12-01", { owner_id: "them", shared: true })];
  assert.deepEqual(filterEntries(list, "all", "me").map((x) => x.id), ["1", "2", "3"]);
  assert.deepEqual(filterEntries(list, "mine", "me").map((x) => x.id), ["1", "2"]);
  assert.deepEqual(filterEntries(list, "partner", "me").map((x) => x.id), ["3"]);
  assert.deepEqual(filterEntries(list, "private", "me").map((x) => x.id), ["1"]);
});

test("entries group by month in order", () => {
  const groups = groupByMonth(sortEntries([e("a", "2026-12-05"), e("b", "2026-12-01"), e("c", "2026-11-20"), e("d", "2025-12-05")]));
  assert.deepEqual(groups.map((g) => [g.key, g.items.length]), [["2026-12", 2], ["2026-11", 1], ["2025-12", 1]]);
  assert.deepEqual(groupByMonth([]), []);
});

test("month and day labels in both languages", () => {
  assert.equal(monthLabel("2026-12", false), "December 2026");
  assert.equal(monthLabel("2026-12", true), "декабрь 2026 г.");
  assert.equal(dayLabel("2026-12-05", "2026-12-05", false), "Today");
  assert.equal(dayLabel("2026-12-04", "2026-12-05", false), "Yesterday");
  assert.equal(dayLabel("2026-12-02", "2026-12-05", false), "Wed 2 Dec");
  assert.equal(dayLabel("2025-12-02", "2026-12-05", false), "Tue, 2 Dec 2025");
  assert.equal(dayLabel("2026-12-05", "2026-12-05", true), "Сегодня");
  assert.deepEqual(dayBadge("2026-12-05", false), { day: "5", weekday: "Sat" });
});

test("on this day: the same date in an earlier year", () => {
  const list = [e("now", "2026-12-05"), e("last", "2025-12-05"), e("old", "2024-12-05"), e("other", "2025-12-06")];
  assert.deepEqual(onThisDay(list, "2026-12-05").map((x) => [x.entry.id, x.yearsAgo]), [["last", 1], ["old", 2]]);
  assert.deepEqual(onThisDay([], "2026-12-05"), []);
});

test("photo layouts", () => {
  assert.deepEqual(galleryLayout(0), { layout: "none", shown: 0, more: 0 });
  assert.deepEqual(galleryLayout(1), { layout: "one", shown: 1, more: 0 });
  assert.deepEqual(galleryLayout(2), { layout: "two", shown: 2, more: 0 });
  assert.deepEqual(galleryLayout(3), { layout: "three", shown: 3, more: 0 });
  assert.deepEqual(galleryLayout(4), { layout: "four", shown: 4, more: 0 });
  assert.deepEqual(galleryLayout(9), { layout: "four", shown: 4, more: 5 });
});

test("a typed date must be real and not in the future", () => {
  assert.equal(chosenDay("2026-12-01", "2026-12-05"), "2026-12-01");
  assert.equal(chosenDay("2026-12-09", "2026-12-05"), "2026-12-05");
  assert.equal(chosenDay("2026-02-30", "2026-12-05"), "2026-12-05");
  assert.equal(chosenDay("yesterday", "2026-12-05"), "2026-12-05");
  assert.equal(chosenDay("", "2026-12-05"), "2026-12-05");
});

test("photos keep their order and the voice note is found", () => {
  const m = { files: [{ id: "b", kind: "image", position: 1 }, { id: "v", kind: "audio", position: 0 }, { id: "a", kind: "image", position: 0 }] };
  assert.deepEqual(photosOf(m).map((f) => f.id), ["a", "b"]);
  assert.equal(voiceOf(m).id, "v");
  assert.equal(voiceOf({ files: [] }), null);
});

test("a photo is fitted inside the size limit without enlarging", () => {
  assert.deepEqual(fitWithin(4000, 3000, 1800), { width: 1800, height: 1350 });
  assert.deepEqual(fitWithin(3000, 4000, 1800), { width: 1350, height: 1800 });
  assert.deepEqual(fitWithin(800, 600, 1800), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(10000, 1, 1800), { width: 1800, height: 1 });
});

test("photos and videos share the gallery in the order they were added", () => {
  const m = { files: [{ id: "v", kind: "video", position: 1 }, { id: "a", kind: "image", position: 0 }, { id: "r", kind: "audio", position: 0 }, { id: "b", kind: "image", position: 2 }] };
  assert.deepEqual(visualsOf(m).map((f) => f.id), ["a", "v", "b"]);
  assert.deepEqual(photosOf(m).map((f) => f.id), ["a", "b"]);
});

test("a video's type comes from the file, or from its ending when the phone leaves it empty", () => {
  assert.equal(videoTypeOf({ name: "a.mp4", type: "video/mp4" }), "video/mp4");
  assert.equal(videoTypeOf({ name: "IMG_1.MOV", type: "video/quicktime" }), "video/quicktime");
  assert.equal(videoTypeOf({ name: "IMG_1.MOV", type: "" }), "video/quicktime");
  assert.equal(videoTypeOf({ name: "clip.webm", type: "" }), "video/webm");
  assert.equal(videoTypeOf({ name: "clip.mkv", type: "video/x-matroska" }), null);
  assert.equal(videoTypeOf({ name: "photo.jpg", type: "image/jpeg" }), null);
  assert.equal(videoTypeOf({ name: "doc.pdf", type: "" }), null);
});

test("every reason a file was refused has plain words in both languages, and unknown ones fall back to a retry hint", () => {
  for (const code of ["limit", "unsupported", "too_large", "update", "unavailable", "unreadable", "failed", "anything-else"]) {
    const [en, ru] = refusalText(code);
    assert.ok(en.length > 10 && ru.length > 10, code);
    assert.ok(!/[–—]/.test(en + ru), "no dashes: " + code);
  }
  assert.equal(refusalText("limit")[0], "A memory holds up to 12 photos and videos.");
  assert.match(refusalText("nonsense")[0], /Try again/);
});
