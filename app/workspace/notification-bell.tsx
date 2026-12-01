"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { Icon, type IconName } from "../icons";
import { translator, type Mode } from "../../lib/demo";
import { badge, type Inbox } from "../../lib/inbox";
import { agoLabel } from "../../lib/teacher-view";
import { markAllRead, markRead, readInbox } from "./inbox-actions";
import { syncReminders } from "./couple-actions";

/** The calls the bell makes. Replaceable so the bell can be exercised without a server. */
export type InboxApi = {
  read: () => Promise<Inbox>;
  markRead: (ids: string[]) => Promise<void>;
  markAll: () => Promise<void>;
  /** Writes birthday and anniversary reminders that are due; returns how many are new. */
  sync?: () => Promise<number>;
};
const serverApi: InboxApi = { read: readInbox, markRead, markAll: markAllRead, sync: syncReminders };

/**
 * The notification bell: a count of what is new, and a list that opens at once. Marking things as read is
 * shown immediately and saved in the background; new notifications arrive on their own.
 */
export function NotificationBell({
  mode,
  userId,
  initial,
  api,
}: {
  mode: Mode;
  userId: string;
  initial: Inbox;
  api?: InboxApi;
}) {
  const t = translator(mode);
  const calls = api ?? serverApi;
  const [open, setOpen] = useState(false);
  const [inbox, setInbox] = useState<Inbox>(initial);
  // "5 min ago" is measured from the moment the list was opened.
  const [stamp, setStamp] = useState(() => Date.now());
  const root = useRef<HTMLDivElement>(null);
  // How many of our own "mark as read" saves are still on their way: polls wait for them.
  const saving = useRef(0);

  useEffect(() => {
    let live = true;
    async function refresh() {
      if (!live || document.hidden || saving.current > 0) return;
      try {
        const fresh = await calls.read();
        if (live && saving.current === 0) setInbox(fresh);
      } catch {
        /* the next check tries again */
      }
    }
    // Birthday and anniversary reminders are written when the app is opened, at most every few hours.
    async function remind() {
      if (!calls.sync) return;
      try {
        const last = Number(localStorage.getItem("lingora-reminders") || 0);
        if (Date.now() - last < 3 * 3600 * 1000) return;
        localStorage.setItem("lingora-reminders", String(Date.now()));
      } catch {
        /* storage blocked: check this once per page load */
      }
      try {
        if ((await calls.sync()) > 0) await refresh();
      } catch {
        /* the next visit tries again */
      }
    }
    void remind();
    // Checks every half minute and whenever the app comes back to the front...
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    // ...and hears about new notifications the moment they are written.
    const client = api
      ? null
      : createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
    const channel = client
      ?.channel("inbox-" + userId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: "user_id=eq." + userId }, refresh)
      .subscribe();
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      if (client && channel) void client.removeChannel(channel);
    };
  }, [calls, api, userId]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  async function save(run: () => Promise<void>) {
    saving.current += 1;
    try {
      await run();
    } catch {
      /* the next check shows the true state */
    } finally {
      saving.current -= 1;
    }
  }
  function read(id: string) {
    const item = inbox.items.find((i) => i.id === id);
    if (!item || item.read) return;
    setInbox((cur) => ({ unread: Math.max(0, cur.unread - 1), items: cur.items.map((i) => (i.id === id ? { ...i, read: true } : i)) }));
    void save(() => calls.markRead([id]));
  }
  function readAll() {
    setInbox((cur) => ({ unread: 0, items: cur.items.map((i) => ({ ...i, read: true })) }));
    void save(() => calls.markAll());
  }
  const label = t("Notifications", "Уведомления") + (inbox.unread > 0 ? ", " + t(`${inbox.unread} new`, `новых: ${inbox.unread}`) : "");

  return (
    <div className="profile-menu bell" ref={root}>
      <button type="button" className="bell-btn" aria-haspopup="true" aria-expanded={open} aria-label={label} onClick={() => {
          setStamp(Date.now());
          setOpen((v) => !v);
        }}>
        <Icon name="bell" size={22} />
        {inbox.unread > 0 && (
          <span className="bell-badge" aria-hidden="true">
            {badge(inbox.unread)}
          </span>
        )}
      </button>
      {open && (
        <div className="menu-panel bell-panel" role="region" aria-label={t("Notifications", "Уведомления")}>
          <div className="bell-head">
            <strong>{t("Notifications", "Уведомления")}</strong>
            {inbox.unread > 0 && (
              <button type="button" className="ghost compact" onClick={readAll}>
                {t("Mark all as read", "Прочитано")}
              </button>
            )}
          </div>
          {inbox.items.length === 0 ? (
            <p className="bell-empty">
              <Icon name="bell" size={22} /> {t("You are all caught up.", "Новых уведомлений нет.")}
            </p>
          ) : (
            <ul className="bell-list">
              {inbox.items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className={"bell-item" + (item.read ? "" : " unread")}
                    onClick={() => {
                      read(item.id);
                      setOpen(false);
                    }}
                  >
                    <span className="bell-ico" aria-hidden="true">
                      <Icon name={item.icon as IconName} size={18} />
                    </span>
                    <span className="bell-text">
                      <b>{t(...item.title)}</b>
                      {item.detail && <small>{t(...item.detail)}</small>}
                      <time dateTime={item.at} suppressHydrationWarning>
                        {agoLabel(item.at, new Date(stamp), mode === "ru")}
                      </time>
                    </span>
                    {!item.read && <i className="bell-dot" aria-label={t("New", "Новое")} />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

