"use server";
import { account } from "../../lib/db/server";
import { loadInbox } from "../../lib/inbox-server";
import type { Inbox } from "../../lib/inbox";

/** The latest notifications and the unread count, for the bell to refresh itself. */
export async function readInbox(): Promise<Inbox> {
  const { db } = await account();
  return loadInbox(db);
}

const id = /^[0-9a-f-]{36}$/i;

/** Marks some notifications read. Only the person's own rows can be touched (the database enforces it). */
export async function markRead(ids: string[]) {
  const { db } = await account();
  const wanted = ids.filter((x) => id.test(x)).slice(0, 50);
  if (!wanted.length) return;
  const { error } = await db.from("notifications").update({ read_at: new Date().toISOString() }).in("id", wanted).is("read_at", null);
  if (error) throw Error("Could not update notifications");
}

export async function markAllRead() {
  const { db } = await account();
  const { error } = await db.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (error) throw Error("Could not update notifications");
}
