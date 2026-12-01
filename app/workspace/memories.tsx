"use client";
import { useState } from "react";
import Link from "next/link";
import { translator, type Mode } from "../../lib/demo";
import { Recorder } from "./recorder";
import { removeMemory, saveMemory, shareMemory, updateMemory } from "./together-actions";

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
      <Link href={"/workspace/" + journey + "/together"}>
        ← {t("Together", "Вместе")}
      </Link>
      <h1>{t("Our moments", "Наши моменты")}</h1>
      <p>
        {t(
          "A memory stays visible only to you until you share it. You can make it private again or delete it.",
          "Воспоминание видите только вы, пока сами им не поделитесь. Его можно снова скрыть или удалить."
        )}
      </p>
      <form
        className="panel settings"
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
        <h2>{t("Keep a moment", "Сохранить момент")}</h2>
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
        <button disabled={!!clip && !consent}>
          {t("Save memory", "Сохранить воспоминание")}
        </button>
      </form>
      {items.map((item) => {
        const mine = item.owner_id === userId;
        return (
          <article className="panel" key={item.id}>
            <small>
              {mine
                ? item.shared
                  ? t("Shared with your partner", "Видно партнёру")
                  : t("Only you", "Только вы")
                : t("Shared by your partner", "Поделился партнёр")}
            </small>
            <h2>{item.title}</h2>
            {item.body && <p className="preserve">{item.body}</p>}
            {item.media_kind && (
              <p>
                <a href={"/workspace/" + journey + "/memories/" + item.id + "/media"}>
                  {item.media_kind === "image"
                    ? t("Open photo", "Открыть фото")
                    : t("Open recording", "Открыть запись")}
                </a>
              </p>
            )}
            {mine && (
              <>
                <form action={updateMemory.bind(null, journey, item.id)}>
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
          </article>
        );
      })}
      {!items.length && (
        <p>{t("No memories yet.", "Пока нет воспоминаний.")}</p>
      )}
    </main>
  );
}
