"use client";
import { useState, useTransition } from "react";
import { Icon } from "../../icons";
import { Select } from "../../select";
import { DatePicker } from "../../date-picker";
import { Swap } from "../../swap-label";
import { translator, type Mode } from "../../../lib/demo";
import { STAGES, daysBetween, durationText, inDaysLabel, makeDay, nextYearly, stageLabel, yearsText, togetherFor } from "../../../lib/couple";
import { saveStory } from "../couple-actions";

export type Story = { started_on: string | null; stage: string; how_met: string };

const known = (stage: string) => STAGES.some((s) => s[0] === stage);

/**
 * The couple's shared story: how long they have been together, where they are, how they met. Either of them
 * can change it. A saved change shows at once and is put back only if saving fails.
 */
export function StoryCard({ mode, story, today }: { mode: Mode; story: Story; today: string }) {
  const t = translator(mode);
  const ru = mode === "ru";
  const [shown, setShown] = useState(story);
  const [seen, setSeen] = useState(story);
  const [editing, setEditing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  // What is typed in the form. Kept if saving fails, so nothing has to be written twice.
  const [day, setDay] = useState(story.started_on ?? "");
  const [how, setHow] = useState(story.how_met);
  // The server sent something new (the other person edited, or ours was saved): show it.
  if (story !== seen) {
    setSeen(story);
    setShown(story);
  }
  const [stage, setStage] = useState(known(shown.stage) ? shown.stage : shown.stage ? "other" : "");
  const [other, setOther] = useState(known(shown.stage) ? "" : shown.stage);
  const together = shown.started_on ? togetherFor(shown.started_on, today) : null;
  const empty = !shown.started_on && !shown.stage && !shown.how_met;
  const since = shown.started_on
    ? new Date(shown.started_on + "T00:00:00Z").toLocaleDateString(ru ? "ru-RU" : "en-GB", { dateStyle: "long", timeZone: "UTC" })
    : "";

  function open() {
    setDay(shown.started_on ?? "");
    setHow(shown.how_met);
    setStage(known(shown.stage) ? shown.stage : shown.stage ? "other" : "");
    setOther(known(shown.stage) ? "" : shown.stage);
    setFailed(false);
    setEditing(true);
  }

  return (
    <section className="panel story" aria-labelledby="story-title">
      <div className="between">
        <h2 id="story-title">{t("Our story", "Наша история")}</h2>
        {!editing && (
          <button type="button" onClick={open}>
            <Icon name="edit" size={18} /> {empty ? t("Add", "Добавить") : t("Edit", "Изменить")}
          </button>
        )}
      </div>
      {!editing ? (
        empty ? (
          <p className="story-empty">
            {t(
              "Add the day you started dating and watch the days add up. You can fill in as much or as little as you like.",
              "Добавьте день, когда вы начали встречаться, и смотрите, как копятся дни. Заполните сколько хотите."
            )}
          </p>
        ) : (
          <>
            {together && (
              <p className="story-count">
                <strong>{durationText(together, ru)}</strong>
                <span>
                  {t("together", "вместе")} · {together.total.toLocaleString(ru ? "ru-RU" : "en-GB")} {t("days since", "дн. с")} {since}
                </span>
              </p>
            )}
            {shown.started_on && together && (
              <p className="story-next">
                <Icon name="calendar" size={16} />{" "}
                {(() => {
                  const [sy, sm, sd] = [Number(shown.started_on.slice(0, 4)), Number(shown.started_on.slice(5, 7)), Number(shown.started_on.slice(8, 10))];
                  // Started today (or this year): the first anniversary is a year on.
                  let next = nextYearly(sm, sd, today);
                  if (Number(next.slice(0, 4)) <= sy) next = nextYearly(sm, sd, makeDay(sy + 1, 1, 1));
                  const left = daysBetween(today, next);
                  const years = Number(next.slice(0, 4)) - sy;
                  if (ru) {
                    const when = inDaysLabel(left, true);
                    const lead = when.charAt(0).toUpperCase() + when.slice(1);
                    if (years === 1) return left === 0 ? "Сегодня вашей паре исполняется год" : `${lead} вашей паре исполнится год`;
                    return `${lead} вам ${left === 0 ? "исполняется" : "исполнится"} ${yearsText(years, true)} вместе`;
                  }
                  if (years === 1) return "Your first anniversary is " + inDaysLabel(left, false);
                  return `Year ${years} together is ` + inDaysLabel(left, false);
                })()}
              </p>
            )}
            {shown.stage && (
              <p>
                <span className="chip rose">
                  <Icon name="heart" size={14} /> {stageLabel(shown.stage, ru)}
                </span>
              </p>
            )}
            {shown.how_met && (
              <div className="story-how">
                <small>{t("How we met", "Как мы познакомились")}</small>
                <p>{shown.how_met}</p>
              </div>
            )}
          </>
        )
      ) : (
        <form
          className="couple-form"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const next: Story = {
              started_on: String(data.get("started_on") || "") || null,
              stage: stage === "other" ? other.trim().slice(0, 40) : stage,
              how_met: String(data.get("how_met") || "").trim(),
            };
            const before = shown;
            setShown(next);
            setEditing(false);
            setFailed(false);
            start(async () => {
              try {
                await saveStory(data);
              } catch {
                setShown(before);
                setFailed(true);
                setEditing(true);
              }
            });
          }}
        >
          <div className="couple-field">
            <span>{t("The day we started dating", "День, когда мы начали встречаться")}</span>
            <DatePicker
              label={t("The day we started dating", "День, когда мы начали встречаться")}
              mode={mode}
              today={today}
              max={today}
              name="started_on"
              value={day}
              onChange={setDay}
              clearable
            />
          </div>
          <div className="couple-field">
            <span id="stage-label">{t("Where we are", "Наш статус")}</span>
            <Select
              label={t("Where we are", "Наш статус")}
              name="stage"
              value={stage}
              onChange={setStage}
              options={[
                { value: "", label: t("Not set", "Не указано") },
                ...STAGES.map((s) => ({ value: s[0], label: s[ru ? 2 : 1] })),
                { value: "other", label: t("In our own words…", "Своими словами…") },
              ]}
            />
            {stage === "other" && (
              <input
                className="text-input"
                name="stage_other"
                value={other}
                maxLength={40}
                aria-label={t("In our own words", "Своими словами")}
                placeholder={t("In our own words", "Своими словами")}
                onChange={(e) => setOther(e.target.value)}
              />
            )}
          </div>
          <label className="couple-field">
            {t("How we met", "Как мы познакомились")}
            <textarea name="how_met" rows={3} maxLength={500} value={how} onChange={(e) => setHow(e.target.value)} />
          </label>
          <div className="row">
            <button className="primary" disabled={pending} aria-busy={pending}>
              <Icon name="check" size={18} /> <Swap on={pending} idle={t("Save", "Сохранить")} active={t("Saving…", "Сохраняем…")} />
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              {t("Cancel", "Отмена")}
            </button>
          </div>
        </form>
      )}
      {failed && <p role="alert" className="feedback try">{t("Could not save. Try again.", "Не удалось сохранить. Попробуйте ещё раз.")}</p>}
    </section>
  );
}
