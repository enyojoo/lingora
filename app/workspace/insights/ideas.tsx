"use client";
import { startTransition, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { translator, type Mode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { AudioButton } from "../../activities";
import { deleteInsights, markIdea, setSharing } from "./actions";
import { useInstant } from "../instant";

export type { IdeaView } from "../../../lib/care-view";
import type { IdeaView } from "../../../lib/care-view";

export function Ideas({ mode, items }: { mode: Mode; items: IdeaView[] }) {
  const t = translator(mode);
  const router = useRouter();
  // What the person just chose, shown at once; the server catches up behind it.
  const [chosen, setChosen] = useState<Record<string, "done" | "skip" | "clear">>({});
  const effort = { quick: t("2 minutes", "2 минуты"), medium: t("20 minutes", "20 минут"), big: t("An evening", "Целый вечер") };
  const set = async (id: string, status: "done" | "skip" | "clear") => {
    setChosen((c) => ({ ...c, [id]: status }));
    try {
      await markIdea(id, status);
    } catch {
      setChosen((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== id)));
    }
    startTransition(() => router.refresh());
  };
  const statusOf = (it: IdeaView) => (chosen[it.id] === "done" ? "done" : chosen[it.id] === "clear" ? undefined : it.status);
  return (
    <div className="care-grid">
      {items.filter((it) => chosen[it.id] !== "skip").map((it) => (
        <article key={it.id} className={"care-card" + (statusOf(it) === "done" ? " done" : "")}>
          <div className="between">
            <span className="chip gold"><Icon name="clock" size={14} /> {effort[it.effort]}</span>
            {statusOf(it) === "done" && <span className="chip"><Icon name="check" size={14} /> {t("Done", "Сделано")}</span>}
          </div>
          <p><strong>{it.text}</strong></p>
          <p className="hint" style={{ textAlign: "left" }}>{it.why}</p>
          {it.phrase && (
            <div className="say-box">
              <small>{t("Say it in their language", "Скажите на их языке")}</small>
              <strong lang={it.phrase.lang}>{it.phrase.text}</strong>
              {it.phrase.gloss && <span>{it.phrase.gloss}</span>}
              <AudioButton phrase={it.phrase.text} t={t} language={it.phrase.lang} />
            </div>
          )}
          <div className="row">
            {statusOf(it) !== "done" ? (
              <button className="primary" onClick={() => void set(it.id, "done")}>
                <Icon name="check" size={18} /> {t("I did this", "Готово")}
              </button>
            ) : (
              <button onClick={() => void set(it.id, "clear")}>{t("Undo", "Отменить")}</button>
            )}
            <button className="ghost" onClick={() => void set(it.id, "skip")}>
              {t("Not for us, show another", "Не про нас, покажите другую")}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

/** Inline switch that shares or hides one result. Both switches are saved together. */
export function ShareToggle({
  mode,
  partner,
  kind,
  love,
  personality,
  ready,
}: {
  mode: Mode;
  partner: string;
  kind: "love" | "personality";
  love: boolean;
  personality: boolean;
  ready: boolean;
}) {
  const t = translator(mode);
  const router = useRouter();
  const actual = kind === "love" ? love : personality;
  const shown = useInstant(actual);
  const on = shown.value;
  return (
    <div className="share-inline">
      <span>
        <b>{on ? t("Visible to", "Видно") + " " + partner : t("Only you can see this", "Видно только вам")}</b>
        <small>{ready ? t("You can change this any time.", "Это можно изменить в любой момент.") : t("Finish it first to share.", "Сначала пройдите, чтобы поделиться.")}</small>
      </span>
      <button
        role="switch"
        aria-checked={on}
        className={"switch" + (on ? " on" : "")}
        disabled={!ready}
        aria-label={kind === "love" ? t("Share my love languages", "Поделиться языками любви") : t("Share my personality profile", "Поделиться профилем личности")}
        onClick={async () => {
          const next = !on;
          shown.choose(next);
          try {
            await setSharing(kind === "love" ? next : love, kind === "personality" ? next : personality);
          } catch {
            shown.revert();
          }
          startTransition(() => router.refresh());
        }}
      >
        <i />
      </button>
    </div>
  );
}

export function DeleteResults({ mode }: { mode: Mode }) {
  const t = translator(mode);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  return (
    <details className="delete-results">
      <summary>{t("Delete my results", "Удалить мои результаты")}</summary>
      <p>{t("This erases your love languages, personality profile and your choices on suggestions. It cannot be undone.", "Это удалит ваши языки любви, профиль личности и ваши отметки о подсказках. Отменить нельзя.")}</p>
      {!confirm ? (
        <button onClick={() => setConfirm(true)}>{t("Delete…", "Удалить…")}</button>
      ) : (
        <button
          className="primary danger"
          disabled={pending}
          onClick={() => start(async () => { await deleteInsights(); setConfirm(false); router.refresh(); })}
        >
          {t("Yes, delete everything", "Да, удалить всё")}
        </button>
      )}
    </details>
  );
}
