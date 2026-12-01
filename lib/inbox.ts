/** The bell's inbox: raw database rows become short messages with a link, in both languages. */
export const kinds = ["homework_new", "homework_answer", "homework_feedback", "lesson_invite", "duel_started"] as const;
export type NoticeKind = (typeof kinds)[number];

export type NoticeRow = {
  id: string;
  journey_id: string | null;
  kind: string;
  data: unknown;
  created_at: string;
  read_at: string | null;
};

export type IconKey = "homework" | "send" | "chat" | "together" | "play";
export type InboxItem = {
  id: string;
  kind: NoticeKind;
  /** The message as [English, Russian]. */
  title: [string, string];
  /** A second line, such as the lesson's name. */
  detail: [string, string] | null;
  href: string;
  at: string;
  read: boolean;
  icon: IconKey;
};
export type Inbox = { unread: number; items: InboxItem[] };
export const emptyInbox: Inbox = { unread: 0, items: [] };

const text = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isKind = (k: string): k is NoticeKind => (kinds as readonly string[]).includes(k);
const uuid = /^[0-9a-f-]{36}$/i;
const lessonId = /^(ru-en|en-ru)-\d{3}$/;

const GAMES = ["dash", "find", "listen"];

/**
 * Describes one notification. `lessonTitle` supplies a lesson's name (it needs the course data, which only
 * the server has). Returns null for rows that cannot be shown, so a bad row never breaks the bell.
 */
export function describe(row: NoticeRow, lessonTitle: (id: string) => [string, string] | null): InboxItem | null {
  if (!isKind(row.kind) || !row.journey_id || !uuid.test(row.journey_id)) return null;
  const d = (row.data && typeof row.data === "object" ? row.data : {}) as Record<string, unknown>;
  const actor = text(d.actor);
  const lesson = lessonId.test(text(d.lesson)) ? text(d.lesson) : "";
  const detail = lesson ? lessonTitle(lesson) : null;
  const base = "/workspace/" + row.journey_id;
  const common = { id: row.id, kind: row.kind, at: row.created_at, read: row.read_at !== null, detail } as const;
  switch (row.kind) {
    case "homework_new":
      return { ...common, icon: "homework", href: base + "/homework", title: [`${actor || "Your teacher"} gave you homework`, `${actor || "Преподаватель"} дал(а) вам задание`] };
    case "homework_answer":
      return { ...common, icon: "send", href: base + "/homework", title: [`${actor || "Your partner"} sent an answer to review`, `${actor || "Партнёр"} прислал(а) ответ на проверку`] };
    case "homework_feedback":
      return { ...common, icon: "chat", href: base + "/homework", title: [`${actor || "Your teacher"} replied to your answer`, `${actor || "Преподаватель"} ответил(а) на ваш ответ`] };
    case "lesson_invite": {
      if (!lesson) return null;
      return { ...common, icon: "together", href: base + "/" + lesson + "/guided", title: [`${actor || "Your partner"} would like to study together`, `${actor || "Партнёр"} предлагает заниматься вместе`] };
    }
    case "duel_started": {
      const session = text(d.session, 40);
      if (!uuid.test(session) || !GAMES.includes(text(d.game, 12))) return null;
      return { ...common, icon: "play", href: base + "/games/duel/" + session, title: [`${actor || "Your partner"} started a word game for two`, `${actor || "Партнёр"} начал(а) игру на двоих`] };
    }
  }
}

/** Newest first, bad rows dropped, and the unread count taken from the rows shown plus any beyond them. */
export function buildInbox(rows: NoticeRow[], lessonTitle: (id: string) => [string, string] | null, unreadTotal?: number): Inbox {
  const items = rows
    .map((r) => describe(r, lessonTitle))
    .filter((i): i is InboxItem => i !== null)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const shown = items.filter((i) => !i.read).length;
  return { unread: Math.max(shown, unreadTotal ?? 0), items };
}

/** The badge text: nothing at zero, a number up to 9, then "9+". */
export const badge = (n: number) => (n <= 0 ? "" : n > 9 ? "9+" : String(n));
