import assert from "node:assert/strict";
import test from "node:test";
import { describe, buildInbox, badge } from "../lib/inbox.ts";

const J = "9f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const S = "11111111-2222-4333-8444-555555555555";
const title = (id) => (id === "ru-en-005" ? ["Where are you from?", "Откуда ты?"] : null);
const row = (over) => ({ id: "n1", journey_id: J, kind: "homework_new", data: { actor: "Boris", lesson: "ru-en-005" }, created_at: "2026-12-05T10:00:00Z", read_at: null, ...over });

test("each kind has a message in both languages and a link to the right place", () => {
  const hw = describe(row({}), title);
  assert.deepEqual(hw.title, ["Boris gave you homework", "Boris дал(а) вам задание"]);
  assert.deepEqual(hw.detail, ["Where are you from?", "Откуда ты?"]);
  assert.equal(hw.href, `/workspace/${J}/homework`);
  assert.equal(hw.icon, "homework");
  assert.equal(describe(row({ kind: "homework_answer", data: { actor: "Anna" } }), title).title[0], "Anna sent an answer to review");
  assert.equal(describe(row({ kind: "homework_feedback", data: { actor: "Boris" } }), title).title[0], "Boris replied to your answer");
  const invite = describe(row({ kind: "lesson_invite", data: { actor: "Boris", lesson: "ru-en-005" } }), title);
  assert.equal(invite.href, `/workspace/${J}/ru-en-005/guided`);
  assert.equal(invite.title[0], "Boris would like to study together");
  const duel = describe(row({ kind: "duel_started", data: { actor: "Anna", session: S, game: "listen", lesson: "ru-en-005" } }), title);
  assert.equal(duel.href, `/workspace/${J}/games/duel/${S}`);
  assert.equal(duel.title[1], "Anna начал(а) игру на двоих");
});

test("a missing name falls back to a friendly word", () => {
  assert.equal(describe(row({ data: {} }), title).title[0], "Your teacher gave you homework");
  assert.equal(describe(row({ kind: "homework_answer", data: {} }), title).title[0], "Your partner sent an answer to review");
});

test("bad rows are dropped, never shown or thrown", () => {
  assert.equal(describe(row({ kind: "unknown" }), title), null);
  assert.equal(describe(row({ journey_id: null }), title), null);
  assert.equal(describe(row({ journey_id: "../../etc" }), title), null);
  assert.equal(describe(row({ kind: "lesson_invite", data: { lesson: "../x" } }), title), null);
  assert.equal(describe(row({ kind: "duel_started", data: { session: "nope", game: "dash" } }), title), null);
  assert.equal(describe(row({ kind: "duel_started", data: { session: S, game: "chess" } }), title), null);
  assert.equal(describe(row({ data: null }), title).title[0], "Your teacher gave you homework");
});

test("text is trimmed and cut so a long name cannot take over the bell", () => {
  const long = describe(row({ data: { actor: "  " + "x".repeat(300) + "  " } }), title);
  assert.ok(long.title[0].length < 120);
});

test("the inbox is newest first, with an unread count", () => {
  const inbox = buildInbox(
    [row({ id: "old", created_at: "2026-12-01T10:00:00Z", read_at: "2026-12-02T00:00:00Z" }), row({ id: "new", created_at: "2026-12-05T10:00:00Z" }), row({ id: "bad", kind: "x" })],
    title
  );
  assert.deepEqual(inbox.items.map((i) => i.id), ["new", "old"]);
  assert.equal(inbox.unread, 1);
  assert.equal(inbox.items[1].read, true);
  // more unread exist than are listed
  assert.equal(buildInbox([row({})], title, 12).unread, 12);
});

test("the badge", () => {
  assert.deepEqual([0, 1, 9, 10, 57, -1].map(badge), ["", "1", "9", "9+", "9+", ""]);
});
