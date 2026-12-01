"use client";
import { useState } from "react";
import { Avatar } from "./avatar";
import { Icon } from "../icons";
import { translator, type Mode } from "../../lib/demo";
import { dayBadge, dayLabel, visualsOf, voiceOf, type MemoryEntry } from "../../lib/memories";
import { removeMemory, shareMemory } from "./together-actions";
import { useInstant } from "./instant";
import { MemoryForm } from "./memory-form";
import { fileUrl, MemoryGallery } from "./memory-gallery";

/** One memory on the timeline: its date on the left, the card on the right, and (for your own) quick actions. */
export function MemoryCard({
  entry,
  journey,
  mode,
  today,
  mine,
  author,
  photo,
  partnerName,
  editing,
  onEdit,
  onClose,
}: {
  entry: MemoryEntry;
  journey: string;
  mode: Mode;
  today: string;
  mine: boolean;
  author: string;
  photo: string | null;
  partnerName: string;
  editing: boolean;
  onEdit: () => void;
  onClose: () => void;
}) {
  const t = translator(mode);
  const ru = mode === "ru";
  const badge = dayBadge(entry.happened_on, ru);
  const shared = useInstant(entry.shared);
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState(false);
  const photos = visualsOf(entry);
  const voice = voiceOf(entry);
  const long = entry.body.length > 260 || entry.body.split("\n").length > 5;

  const date = (
    <div className="mem-date" aria-hidden="true">
      <b>{badge.day}</b>
      <small>{badge.weekday}</small>
    </div>
  );

  if (editing)
    return (
      <li className="mem-item" id={"memory-" + entry.id}>
        {date}
        <article className="mem-card editing">
          <MemoryForm journey={journey} mode={mode} today={today} partnerName={partnerName} entry={entry} onDone={onClose} onCancel={onClose} />
        </article>
      </li>
    );

  return (
    <li className="mem-item" id={"memory-" + entry.id}>
      {date}
      <article className="mem-card">
        <div className="mem-head">
          <span className="mem-author">
            <Avatar src={photo} initial={author.charAt(0).toUpperCase()} size={34} />
            <span>
              {author}
              <small>
                {dayLabel(entry.happened_on, today, ru)}
              </small>
            </span>
          </span>
          <span className={"chip " + (mine ? (shared.value ? "" : "rose") : "gold")}>
            {mine ? (
              shared.value ? (
                <><Icon name="together" size={14} /> {t("Shared", "Видно партнёру")}</>
              ) : (
                <><Icon name="lock" size={14} /> {t("Only you", "Только вы")}</>
              )
            ) : (
              <><Icon name="mail" size={14} /> {t("From " + partnerName, "От " + partnerName)}</>
            )}
          </span>
        </div>
        <h3>{entry.title}</h3>
        {entry.body && (
          <>
            <p className={"preserve mem-note" + (long && !expanded ? " clamp" : "")}>{entry.body}</p>
            {long && (
              <button type="button" className="mem-more-btn" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
                {expanded ? t("Show less", "Свернуть") : t("Read more", "Читать дальше")}
              </button>
            )}
          </>
        )}
        <MemoryGallery journey={journey} memory={entry.id} photos={photos} title={entry.title} mode={mode} />
        {voice && (
          <audio
            className="mem-audio"
            controls
            preload="none"
            aria-label={t("Recording", "Запись")}
            src={fileUrl(journey, entry.id, voice.id)}
          />
        )}
        {mine && (
          <div className="mem-actions">
            <span className="mem-share-inline">
              <button
                type="button"
                role="switch"
                aria-checked={shared.value}
                aria-label={t("Share with my partner", "Поделиться с партнёром")}
                className={"switch" + (shared.value ? " on" : "")}
                onClick={async () => {
                  const next = !shared.value;
                  shared.choose(next);
                  setProblem(false);
                  try {
                    await shareMemory(journey, entry.id, next);
                  } catch {
                    shared.revert();
                    setProblem(true);
                  }
                }}
              >
                <i />
              </button>
              <span>{shared.value ? t("Shared with " + partnerName, "Видно: " + partnerName) : t("Share with " + partnerName, "Поделиться: " + partnerName)}</span>
            </span>
            <span className="mem-buttons">
              <button type="button" className="compact" onClick={onEdit}>
                <Icon name="edit" size={16} /> {t("Edit", "Изменить")}
              </button>
              {!confirming && (
                <button type="button" className="compact" onClick={() => setConfirming(true)}>
                  <Icon name="trash" size={16} /> {t("Delete", "Удалить")}
                </button>
              )}
            </span>
          </div>
        )}
        {confirming && (
          <div className="mem-confirm" role="alertdialog" aria-label={t("Delete this memory", "Удалить воспоминание")}>
            <p>
              {shared.value
                ? t(
                    "Delete this memory? It will disappear for " + partnerName + " too, along with its photos, videos and recording. This cannot be undone.",
                    "Удалить воспоминание? Оно исчезнет и у: " + partnerName + ", вместе с фото, видео и записью. Отменить нельзя."
                  )
                : t("Delete this memory? Its photos, videos and recording go too. This cannot be undone.", "Удалить воспоминание? Фото, видео и запись тоже исчезнут. Отменить нельзя.")}
            </p>
            <div className="row">
              <button
                type="button"
                className="primary danger"
                onClick={async () => {
                  try {
                    await removeMemory(journey, entry.id);
                  } catch {
                    setProblem(true);
                    setConfirming(false);
                  }
                }}
              >
                {t("Confirm delete", "Подтвердить удаление")}
              </button>
              <button type="button" onClick={() => setConfirming(false)}>
                {t("Keep it", "Оставить")}
              </button>
              {shared.value && (
                <button
                  type="button"
                  onClick={async () => {
                    // Keeps the memory and takes it away from the partner's view only.
                    shared.choose(false);
                    setConfirming(false);
                    setProblem(false);
                    try {
                      await shareMemory(journey, entry.id, false);
                    } catch {
                      shared.revert();
                      setProblem(true);
                    }
                  }}
                >
                  {t("Stop sharing instead", "Лучше скрыть от партнёра")}
                </button>
              )}
            </div>
          </div>
        )}
        {problem && <p role="alert" className="feedback try">{t("That did not work. Please try again.", "Не получилось. Попробуйте ещё раз.")}</p>}
      </article>
    </li>
  );
}
