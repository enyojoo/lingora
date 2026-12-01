"use client";
import { useState } from "react";
import Link from "next/link";
import { translator, type Mode } from "../../lib/demo";
import { Recorder } from "./recorder";
import { Icon } from "../icons";
import { EmptyArt } from "../art";
import { removeMemory, saveMemory, shareMemory, updateMemory } from "./together-actions";
import { BusySubmit } from "../busy-submit";

export type MemoryItem = {
  id: string;
  owner_id: string;
  title: string;
  body: string;
  shared: boolean;
  media_kind: "image" | "audio" | null;
};
export function Memories({
  journey,
  userId,
  items,
  mode,
}: {
  journey: string;
  userId: string;
  items: MemoryItem[];
  mode: Mode;
}) {
  const t = translator(mode);
  const [clip, setClip] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [pendingDelete, setPending] = useState("");
  return (
    <main className="reader">
      <Link className="back" href={"/workspace/" + journey + "/together"}>
        <Icon name="back" size={18} /> {t("Together", "Вместе")}
      </Link>
      <p className="kicker"><Icon name="camera" size={14} /> {t("Memories", "Воспоминания")}</p>
      <h1>{t("Our moments", "Наши моменты")}</h1>
      <p className="intro">
        {t(
          "A memory stays visible only to you until you share it. You can make it private again or delete it.",
          "Воспоминание видите только вы, пока сами им не поделитесь. Его можно снова скрыть или удалить."
        )}
      </p>
      <details className="panel" open={!items.length}>
      <summary><Icon name="plus" size={18} /> {t("Keep a moment", "Сохранить момент")}</summary>
      <form
        className="settings"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          if (clip && consent) {
            form.set("voice", clip);
            form.set("consent", "yes");
          }
          await saveMemory(journey, form);
          event.currentTarget.reset();
          setClip(null);
          setConsent(false);
        }}
      >
        <label>
          {t("Title", "Название")}
          <input name="title" maxLength={160} required />
        </label>
        <label>
          {t("Note", "Заметка")}
          <textarea name="body" maxLength={4000} />
        </label>
        <label>
          {t("Photo, optional", "Фото, по желанию")}
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
        <Recorder t={t} disabled={false} onClip={setClip} />
        <label>
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />{" "}
          {t(
            "I choose to keep this recording with the memory",
            "Я хочу сохранить эту запись вместе с воспоминанием"
          )}
        </label>
        {consent && <input type="hidden" name="consent" value="yes" />}
        <label>
          <input type="checkbox" name="share" value="yes" />{" "}
          {t("Share with my partner", "Поделиться с партнёром")}
        </label>
        <BusySubmit disabled={!!clip && !consent} pending={t("Saving…", "Сохраняем…")}>
          {t("Save memory", "Сохранить воспоминание")}
        </BusySubmit>
      </form>
      </details>
      <div className="memory-grid">
      {items.map((item) => {
        const mine = item.owner_id === userId;
        return (
          <article className="memory" key={item.id}>
            {item.media_kind === "image" && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="memory-photo"
                loading="lazy"
                alt={item.title}
                src={"/workspace/" + journey + "/memories/" + item.id + "/media"}
              />
            )}
            <div className="memory-body">
            <span className={"chip " + (mine ? (item.shared ? "" : "rose") : "gold")}>
              {mine
                ? item.shared
                  ? <><Icon name="together" size={14} /> {t("Shared with your partner", "Видно партнёру")}</>
                  : <><Icon name="lock" size={14} /> {t("Only you", "Только вы")}</>
                : <><Icon name="mail" size={14} /> {t("Shared by your partner", "Поделился партнёр")}</>}
            </span>
            <h2>{item.title}</h2>
            {item.body && <p className="preserve">{item.body}</p>}
            {item.media_kind === "audio" && (
              <audio
                controls
                preload="none"
                aria-label={t("Recording", "Запись")}
                src={"/workspace/" + journey + "/memories/" + item.id + "/media"}
              />
            )}
            {mine && (
              <>
                <details>
                  <summary><Icon name="edit" size={16} /> {t("Edit", "Изменить")}</summary>
                <form className="settings" action={updateMemory.bind(null, journey, item.id)}>
                  <label>
                    {t("Title", "Название")}
                    <input name="title" maxLength={160} required defaultValue={item.title} />
                  </label>
                  <label>
                    {t("Note", "Заметка")}
                    <textarea name="body" maxLength={4000} defaultValue={item.body} />
                  </label>
                  <button>{t("Save changes", "Сохранить изменения")}</button>
                </form>
                </details>
                <div className="row">
                  <button onClick={() => shareMemory(journey, item.id, !item.shared)}>
                    {item.shared
                      ? t("Make private again", "Снова сделать личным")
                      : t("Share with my partner", "Поделиться с партнёром")}
                  </button>
                  {pendingDelete === item.id ? (
                    <button onClick={() => removeMemory(journey, item.id)}>
                      {t("Confirm delete", "Подтвердить удаление")}
                    </button>
                  ) : (
                    <button onClick={() => setPending(item.id)}>
                      {t("Delete", "Удалить")}
                    </button>
                  )}
                </div>
              </>
            )}
            </div>
          </article>
        );
      })}
      </div>
      {!items.length && (
        <div className="empty">
          <EmptyArt kind="photos" />
          <p>{t("No memories yet.", "Пока нет воспоминаний.")}</p>
        </div>
      )}
    </main>
  );
}
