"use client";
import Link from "next/link";
import { startTransition, useOptimistic, useRef, useState } from "react";
import { Icon } from "../../icons";
import { Select } from "../../select";
import { DatePicker } from "../../date-picker";
import { Swap } from "../../swap-label";
import { translator, type Mode } from "../../../lib/demo";
import { MILESTONE_KINDS, milestoneName } from "../../../lib/couple";
import { addMilestone, removeMilestone, updateMilestone } from "../couple-actions";

export type Milestone = { id: string; kind: string; title: string; happened_on: string; memory_id: string | null };
export type MemoryChoice = { id: string; title: string; happened_on: string };

type Change = { add: Milestone } | { remove: string } | { edit: Milestone };
type Draft = { id: string | null; kind: string; title: string; day: string; memory: string };

/**
 * Dated moments the pair has shared, oldest first, each optionally tied to a memory. Either partner can add,
 * change or remove one. Changes show at once; if saving fails the form comes back with what was typed.
 */
export function Milestones({
  mode,
  items,
  memories,
  journey,
  today,
  startedOn,
}: {
  mode: Mode;
  items: Milestone[];
  memories: MemoryChoice[];
  journey: string | null;
  today: string;
  /** The day they started dating, offered as the first date's day. */
  startedOn: string | null;
}) {
  const t = translator(mode);
  const ru = mode === "ru";
  const [list, change] = useOptimistic(items, (current, c: Change) => {
    const next =
      "add" in c ? [...current, c.add] : "edit" in c ? current.map((m) => (m.id === c.edit.id ? c.edit : m)) : current.filter((m) => m.id !== c.remove);
    return next.sort((a, b) => a.happened_on.localeCompare(b.happened_on));
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sent = useRef(0);
  const titleOf = (id: string | null) => (id ? memories.find((m) => m.id === id)?.title ?? null : null);
  const date = (day: string) =>
    new Date(day + "T00:00:00Z").toLocaleDateString(ru ? "ru-RU" : "en-GB", { dateStyle: "long", timeZone: "UTC" });
  const failed = t("Could not save. Try again.", "Не удалось сохранить. Попробуйте ещё раз.");

  const blank = (): Draft => ({ id: null, kind: "first_date", title: "", day: startedOn ?? "", memory: "" });
  const pick = (d: Draft, kind: string): Draft => ({
    ...d,
    kind,
    // The first date is usually the day they started dating.
    day: !d.id && kind === "first_date" && !d.day && startedOn ? startedOn : d.day,
  });

  function submit(form: HTMLFormElement) {
    if (!draft) return;
    const data = new FormData(form);
    const title = draft.title.trim();
    if (!draft.day) return setError(t("Pick the day.", "Выберите день."));
    if (draft.day > today) return setError(t("That day has not come yet.", "Этот день ещё не наступил."));
    if (draft.kind === "custom" && !title) return setError(t("Give it a name.", "Дайте ему название."));
    setError("");
    setBusy(true);
    const saved = draft;
    const row: Milestone = { id: saved.id ?? "new-" + ++sent.current, kind: saved.kind, title, happened_on: saved.day, memory_id: saved.memory || null };
    startTransition(async () => {
      change(saved.id ? { edit: row } : { add: row });
      setDraft(null);
      try {
        if (saved.id) await updateMilestone(saved.id, data);
        else await addMilestone(data);
      } catch {
        // Bring the form back exactly as it was.
        setError(failed);
        setDraft(saved);
      } finally {
        setBusy(false);
      }
    });
  }

  function remove(id: string) {
    setConfirming(null);
    setError("");
    startTransition(async () => {
      change({ remove: id });
      try {
        await removeMilestone(id);
      } catch {
        setError(t("Could not remove. Try again.", "Не удалось удалить. Попробуйте ещё раз."));
      }
    });
  }

  return (
    <section className="panel" aria-labelledby="mile-title">
      <div className="between">
        <h2 id="mile-title">{t("Milestones", "Важные моменты")}</h2>
        {!draft && (
          <button type="button" onClick={() => { setError(""); setDraft(blank()); }}>
            <Icon name="plus" size={18} /> {t("Add", "Добавить")}
          </button>
        )}
      </div>
      {list.length === 0 && !draft && (
        <p className="story-empty">
          {t(
            "First date, first trip, the day you moved in. Add the moments that matter and Lingora will remind you each year.",
            "Первое свидание, первая поездка, день переезда. Добавляйте важные моменты, и Lingora будет напоминать о них каждый год."
          )}
        </p>
      )}
      {list.length > 0 && (
        <ol className="mile-list">
          {list.map((m) => {
            const linked = titleOf(m.memory_id);
            const sending = m.id.startsWith("new-");
            return (
              <li key={m.id} className={draft?.id === m.id ? "editing" : undefined}>
                <span className="mile-dot" aria-hidden="true" />
                <div className="mile-body">
                  <strong>{milestoneName(m, ru)}</strong>
                  <small>{date(m.happened_on)}</small>
                  {linked && journey && m.memory_id && (
                    <Link className="mile-link" href={`/workspace/${journey}/memories#memory-${m.memory_id}`}>
                      <Icon name="image" size={14} /> {linked}
                    </Link>
                  )}
                </div>
                {confirming === m.id ? (
                  <span className="mile-confirm" role="group" aria-label={t("Remove this milestone?", "Удалить этот момент?")}>
                    <button type="button" className="primary danger" onClick={() => remove(m.id)}>{t("Remove", "Удалить")}</button>
                    <button type="button" onClick={() => setConfirming(null)}>{t("Keep", "Оставить")}</button>
                  </span>
                ) : (
                  <span className="mile-actions">
                    <button
                      type="button"
                      className="mile-del"
                      aria-label={t("Edit", "Изменить") + ": " + milestoneName(m, ru)}
                      disabled={sending}
                      onClick={() => {
                        setError("");
                        setDraft({ id: m.id, kind: m.kind, title: m.title, day: m.happened_on, memory: m.memory_id ?? "" });
                      }}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    <button
                      type="button"
                      className="mile-del"
                      aria-label={t("Remove", "Удалить") + ": " + milestoneName(m, ru)}
                      disabled={sending}
                      onClick={() => setConfirming(m.id)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {draft && (
        <form
          className="couple-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <h3>{draft.id ? t("Change this milestone", "Изменить момент") : t("A new milestone", "Новый момент")}</h3>
          <div className="couple-field">
            <span>{t("What happened?", "Что произошло?")}</span>
            <Select
              label={t("What happened?", "Что произошло?")}
              name="kind"
              value={draft.kind}
              onChange={(k) => setDraft(pick(draft, k))}
              options={MILESTONE_KINDS.map((k) => ({ value: k[0], label: k[ru ? 2 : 1] }))}
            />
          </div>
          <label className="couple-field">
            {draft.kind === "custom" ? t("Name", "Название") : t("Name (optional)", "Название (необязательно)")}
            <input name="title" maxLength={80} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <div className="couple-field">
            <span>{t("When?", "Когда?")}</span>
            <DatePicker
              label={t("When?", "Когда?")}
              mode={mode}
              today={today}
              max={today}
              name="happened_on"
              value={draft.day}
              onChange={(day) => setDraft({ ...draft, day })}
            />
          </div>
          {memories.length > 0 && (
            <div className="couple-field">
              <span>{t("Link a memory (optional)", "Связать с воспоминанием (необязательно)")}</span>
              <Select
                label={t("Link a memory", "Связать с воспоминанием")}
                name="memory_id"
                value={draft.memory}
                onChange={(m) => setDraft({ ...draft, memory: m })}
                options={[{ value: "", label: t("None", "Нет") }, ...memories.map((m) => ({ value: m.id, label: m.title }))]}
              />
            </div>
          )}
          <div className="row">
            <button className="primary" disabled={busy} aria-busy={busy}>
              <Icon name="check" size={18} /> <Swap on={busy} idle={t("Save", "Сохранить")} active={t("Saving…", "Сохраняем…")} />
            </button>
            <button type="button" onClick={() => { setDraft(null); setError(""); }}>
              {t("Cancel", "Отмена")}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="feedback try">{error}</p>}
    </section>
  );
}
