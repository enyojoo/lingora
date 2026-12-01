import "server-only";
import { unitContent } from "./course";
import { buildInbox, emptyInbox, type Inbox, type NoticeRow } from "./inbox";

type Result = { data: unknown; error: unknown; count?: number | null };
// The few database calls the inbox needs, written as a shape so any signed-in client fits.
type Db = {
  from: (table: string) => {
    select: (columns: string, options?: { count: "exact"; head: boolean }) => {
      order: (column: string, options: { ascending: boolean }) => { limit: (n: number) => PromiseLike<Result> };
      is: (column: string, value: null) => PromiseLike<Result>;
    };
  };
};

const lessonTitle = (id: string): [string, string] | null => {
  const unit = unitContent(id, id.startsWith("en-ru-"));
  return unit?.kind === "lesson" ? [unit.title[0], unit.title[1]] : null;
};

/**
 * The signed-in person's latest notifications and how many are unread. Quiet on failure: a database without
 * the inbox table, or a slow moment, gives an empty bell rather than a broken page.
 */
export async function loadInbox(db: unknown): Promise<Inbox> {
  try {
    const client = db as Db;
    const [rows, unread] = await Promise.all([
      client.from("notifications").select("id,journey_id,kind,data,created_at,read_at").order("created_at", { ascending: false }).limit(25),
      client.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    ]);
    if (rows.error || !Array.isArray(rows.data)) return emptyInbox;
    return buildInbox(rows.data as NoticeRow[], lessonTitle, unread.error ? undefined : (unread.count ?? undefined));
  } catch {
    return emptyInbox;
  }
}
