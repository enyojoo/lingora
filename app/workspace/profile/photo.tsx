"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { translator, type Mode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { Avatar } from "../avatar";
import { removePhoto, savePhoto } from "../actions";

const SIZE = 320;

/** Crops the middle square of the chosen picture and shrinks it before it leaves the browser. */
async function squarePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("No canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  return await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error("Could not encode"))), "image/jpeg", 0.85)
  );
}

export function PhotoEditor({ mode, photo, initial }: { mode: Mode; photo: string | null; initial: string }) {
  const t = translator(mode);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ url: string; blob: Blob } | null>(null);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  async function choose(file: File | undefined) {
    setMessage("");
    if (!file) return;
    if (!file.type.startsWith("image/")) return setMessage(t("Please choose an image.", "Выберите изображение."));
    try {
      const blob = await squarePhoto(file);
      setPreview({ url: URL.createObjectURL(blob), blob });
    } catch {
      setMessage(t("That picture could not be read.", "Не удалось прочитать это изображение."));
    }
  }
  return (
    <section className="panel photo-card">
      <Avatar src={preview?.url ?? photo} initial={initial} size={96} />
      <div>
        <h2>{t("Profile photo", "Фото профиля")}</h2>
        <p>
          {t(
            "Only you and your partner can see it. It is cropped to a square.",
            "Его видите только вы и ваш партнёр. Фото обрезается до квадрата."
          )}
        </p>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            void choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="row">
          {preview ? (
            <>
              <button
                className="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    try {
                      const form = new FormData();
                      form.set("photo", preview.blob, "photo.jpg");
                      await savePhoto(form);
                      setPreview(null);
                      router.refresh();
                    } catch {
                      setMessage(t("Could not save the photo.", "Не удалось сохранить фото."));
                    }
                  })
                }
               aria-busy={pending}>
                <Icon name="check" size={18} /> {t("Save photo", "Сохранить фото")}
              </button>
              <button disabled={pending} onClick={() => setPreview(null)}>
                {t("Cancel", "Отмена")}
              </button>
            </>
          ) : (
            <>
              <button onClick={() => input.current?.click()}>
                <Icon name="camera" size={18} /> {photo ? t("Change photo", "Сменить фото") : t("Add a photo", "Добавить фото")}
              </button>
              {photo && (
                <button
                  className="ghost"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      try {
                        await removePhoto();
                        router.refresh();
                      } catch {
                        setMessage(t("Could not remove the photo.", "Не удалось удалить фото."));
                      }
                    })
                  }
                >
                  {t("Remove", "Удалить")}
                </button>
              )}
            </>
          )}
        </div>
        {message && <p role="alert" className="feedback try">{message}</p>}
      </div>
    </section>
  );
}
