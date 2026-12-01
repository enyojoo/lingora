"use client";
import { useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { translator, type Mode } from "../../lib/demo";
import { Icon } from "../icons";
import { EmptyArt } from "../art";
import { filterEntries, groupByMonth, monthLabel, onThisDay, photosOf, sortEntries, type Filter, type MemoryEntry } from "../../lib/memories";
import { BackLink } from "./back-link";
import { MemoryCard } from "./memory-card";
import { MemoryForm } from "./memory-form";
import { fileUrl } from "./memory-gallery";

/** Our moments: a timeline of memories by date, with filters, a gentle "on this day", and an easy way to add one. */
export function Memories({
  journey,
  userId,
  items,
  mode,
  today,
  names,
  photos,
  startOpen = false,
}: {
  journey: string;
  userId: string;
  items: MemoryEntry[];
  mode: Mode;
  /** The viewer's calendar day. */
  today: string;
  names: { me: string; partner: string };
  /** Signed links to each person's profile photo, when they have one. */
  photos: { me: string | null; partner: string | null };
  /** Show the new-memory form straight away (the quick "Share a memory" links). */
  startOpen?: boolean;
}) {
  const t = translator(mode);
  const ru = mode === "ru";
  const [filter, setFilter] = useState<Filter>("all");
  const [composing, setComposing] = useState(items.length === 0 || startOpen);
  const router = useRouter();
  const pathname = usePathname();
  // Closing the form also drops "?new=1" from the address, so a reload does not open it again.
  const closeComposer = () => {
    setComposing(false);
    if (startOpen) router.replace(pathname);
  };
  const [editing, setEditing] = useState<string | null>(null);

  const sorted = useMemo(() => sortEntries(items), [items]);
  const visible = useMemo(() => filterEntries(sorted, filter, userId), [sorted, filter, userId]);
  const groups = useMemo(() => groupByMonth(visible), [visible]);
  const echoes = useMemo(() => onThisDay(sorted, today), [sorted, today]);
  const counts = {
    all: sorted.length,
    mine: filterEntries(sorted, "mine", userId).length,
    partner: filterEntries(sorted, "partner", userId).length,
    private: filterEntries(sorted, "private", userId).length,
  };
  const filters: [Filter, string][] = [
    ["all", t("All", "Все")],
    ["mine", t("Mine", "Мои")],
    ["partner", t("From " + names.partner, "От " + names.partner)],
    ["private", t("Only me", "Только я")],
  ];

  return (
    <main className="reader wide memories">
      <BackLink fallback={"/workspace/" + journey + "/together"} label={t("Back", "Назад")} />
      <p className="kicker">
        <Icon name="camera" size={14} /> {t("Memories", "Воспоминания")}
      </p>
      <h1>{t("Our moments", "Наши моменты")}</h1>
      <p className="intro">
        {t(
          "A memory stays visible only to you until you share it. You can make it private again or delete it.",
          "Воспоминание видите только вы, пока сами им не поделитесь. Его можно снова скрыть или удалить."
        )}
      </p>

      <div className="mem-toolbar">
        <div className="pills" role="group" aria-label={t("Show", "Показать")}>
          {filters.map(([id, label]) => (
            <button key={id} type="button" className="pill" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label} <small>{counts[id]}</small>
            </button>
          ))}
        </div>
        {!composing && (
          <button type="button" className="primary" onClick={() => setComposing(true)}>
            <Icon name="plus" size={18} /> {t("Add a memory", "Добавить воспоминание")}
          </button>
        )}
      </div>

      {composing && (
        <section className="mem-composer" aria-label={t("Add a memory", "Добавить воспоминание")}>
          <MemoryForm journey={journey} mode={mode} today={today} partnerName={names.partner} onDone={closeComposer} onCancel={closeComposer} />
        </section>
      )}

      {echoes.length > 0 && filter === "all" && (
        <section className="mem-echo" aria-label={t("On this day", "В этот день")}>
          <h2>
            <Icon name="sparkles" size={20} /> {t("On this day", "В этот день")}
          </h2>
          <ul>
            {echoes.map(({ entry, yearsAgo }) => {
              const cover = photosOf(entry)[0];
              return (
                <li key={entry.id}>
                  <a href={"#memory-" + entry.id}>
                    {cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={fileUrl(journey, entry.id, cover.id)} alt="" loading="lazy" />
                    )}
                    <span>
                      <small>{yearsAgo === 1 ? t("A year ago", "Год назад") : t(`${yearsAgo} years ago`, `${yearsAgo} лет назад`)}</small>
                      <b>{entry.title}</b>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {groups.map((group) => (
        <section className="mem-month" key={group.key} aria-label={monthLabel(group.key, ru)}>
          <h2 className="mem-month-title">
            {monthLabel(group.key, ru)} <small>{group.items.length}</small>
          </h2>
          <ol className="mem-line">
            {group.items.map((entry) => (
              <MemoryCard
                key={entry.id}
                entry={entry}
                journey={journey}
                mode={mode}
                today={today}
                mine={entry.owner_id === userId}
                author={entry.owner_id === userId ? names.me : names.partner}
                photo={entry.owner_id === userId ? photos.me : photos.partner}
                partnerName={names.partner}
                editing={editing === entry.id}
                onEdit={() => setEditing(entry.id)}
                onClose={() => setEditing(null)}
              />
            ))}
          </ol>
        </section>
      ))}

      {!sorted.length && !composing && (
        <div className="empty">
          <EmptyArt kind="photos" />
          <p>{t("No memories yet.", "Пока нет воспоминаний.")}</p>
        </div>
      )}
      {sorted.length > 0 && !visible.length && (
        <div className="empty">
          <p>{t("Nothing here yet.", "Здесь пока ничего нет.")}</p>
        </div>
      )}
    </main>
  );
}
