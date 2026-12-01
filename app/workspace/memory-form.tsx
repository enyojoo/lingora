"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../icons";
import { Recorder } from "./recorder";
import { translator, type Mode } from "../../lib/demo";
import { createBrowserClient } from "@supabase/ssr";
import { MAX_PHOTOS, MAX_VIDEOS, VIDEO_LIMIT, refusalText, videoTypeOf, visualsOf, voiceOf, type MemoryEntry } from "../../lib/memories";
import { videoSize } from "../../lib/video-meta";
import { prepareImage } from "../../lib/image-resize";
import { addMemoryPhoto, addMemoryVideo, addMemoryVoice, createMemory, prepareMemoryVideo, removeMemoryFile, updateMemoryDetails } from "./memory-actions";
import { fileUrl } from "./memory-gallery";
import { DatePicker } from "../date-picker";

type Pick = { key: string; file: File; url: string; video: boolean };

/**
 * Adds a new memory or edits one. Photos are shrunk on the phone and sent one by one, so a big set never
 * hits a size limit and a slow connection shows real progress. If something fails, what was saved is kept
 * and only what is left is tried again.
 */
export function MemoryForm({
  journey,
  mode,
  today,
  partnerName,
  entry,
  onDone,
  onCancel,
}: {
  journey: string;
  mode: Mode;
  today: string;
  partnerName: string;
  /** Present when editing. */
  entry?: MemoryEntry;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = translator(mode);
  const [title, setTitle] = useState(entry?.title ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [day, setDay] = useState(entry?.happened_on ?? today);
  const [share, setShare] = useState(false);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [clip, setClip] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [removeVoice, setRemoveVoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  // What already exists on the server, so a retry never makes a second copy.
  const created = useRef<string | null>(entry?.id ?? null);
  const urls = useRef<string[]>([]);

  const existing = entry ? visualsOf(entry).filter((f) => !removed.includes(f.id)) : [];
  const voice = entry ? voiceOf(entry) : null;
  const room = MAX_PHOTOS - existing.length - picks.length;

  useEffect(() => {
    const all = urls.current;
    return () => all.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  function choose(list: FileList | null) {
    if (!list) return;
    const next: Pick[] = [];
    const notes: string[] = [];
    let videos = picks.filter((p) => p.video).length + existing.filter((f) => f.kind === "video").length;
    for (const file of Array.from(list)) {
      if (next.length >= room) {
        notes.push(t(`A memory holds up to ${MAX_PHOTOS} photos and videos.`, `В одном воспоминании до ${MAX_PHOTOS} фото и видео.`));
        break;
      }
      const isVideo = file.type.startsWith("video/") || videoTypeOf(file) !== null;
      if (isVideo) {
        if (!videoTypeOf(file)) {
          notes.push(t("That video format is not supported. MP4, MOV and WebM work.", "Этот формат видео не поддерживается. Подходят MP4, MOV и WebM."));
          continue;
        }
        if (file.size > VIDEO_LIMIT) {
          notes.push(t("A video can be up to 50 MB. Trim it or pick a shorter one.", "Видео может быть до 50 МБ. Обрежьте его или выберите покороче."));
          continue;
        }
        if (videos >= MAX_VIDEOS) {
          notes.push(t(`A memory holds up to ${MAX_VIDEOS} videos.`, `В одном воспоминании до ${MAX_VIDEOS} видео.`));
          continue;
        }
        videos += 1;
      }
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      next.push({ key: crypto.randomUUID(), file, url, video: isVideo });
    }
    setPicks((p) => [...p, ...next]);
    setError(notes[0] ?? "");
  }

  /** Photos are shrunk and sent through the app; videos go straight to storage with a one-time ticket. */
  /** Each of these returns null when the file was added, or the reason it was not. */
  async function sendVideo(id: string, file: File): Promise<string | null> {
    const type = videoTypeOf(file);
    if (!type) return "unsupported";
    const ticket = await prepareMemoryVideo(journey, id, type, file.size);
    if ("error" in ticket) return ticket.error;
    const client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
    const sent = await client.storage.from("together-media").uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: type });
    if (sent.error) return "failed";
    const size = await videoSize(file);
    const added = await addMemoryVideo(journey, id, ticket.path, size?.width ?? 0, size?.height ?? 0);
    return "error" in added ? added.error : null;
  }
  async function sendPhoto(id: string, file: File): Promise<string | null> {
    let ready;
    try {
      ready = await prepareImage(file);
    } catch {
      return "unreadable";
    }
    const data = new FormData();
    data.set("photo", new File([ready.blob], "photo.jpg", { type: "image/jpeg" }));
    data.set("width", String(ready.width));
    data.set("height", String(ready.height));
    const added = await addMemoryPhoto(journey, id, data);
    return "error" in added ? added.error : null;
  }
  /** One file, tried again once if the connection or server hiccuped (anything not clearly a refusal). */
  async function sendOne(id: string, pick: Pick): Promise<string | null> {
    const run = () => (pick.video ? sendVideo(id, pick.file) : sendPhoto(id, pick.file));
    for (let attempt = 0; ; attempt++) {
      let reason: string | null;
      try {
        reason = await run();
      } catch {
        reason = "failed";
      }
      if (reason !== "failed" || attempt >= 1) return reason;
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !title.trim()) return;
    setSaving(true);
    setError("");
    try {
      const form = new FormData();
      form.set("title", title);
      form.set("body", body);
      form.set("day", day);
      let id = created.current;
      if (entry) await updateMemoryDetails(journey, entry.id, form);
      else if (!id) {
        if (share) form.set("share", "yes");
        id = (await createMemory(journey, form)).id;
        created.current = id;
      }
      if (!id) throw Error("no memory");
      for (const file of removed) await removeMemoryFile(journey, id, file);
      setRemoved([]);
      const reasons: string[] = [];
      const total = picks.length;
      let n = 0;
      for (const pick of picks) {
        n += 1;
        setProgress(
          pick.video
            ? t(`Uploading video ${n} of ${total}. This can take a minute…`, `Загружаем видео ${n} из ${total}. Это может занять минуту…`)
            : t(`Adding ${n} of ${total}…`, `Добавляем ${n} из ${total}…`)
        );
        const reason = await sendOne(id, pick);
        if (reason) reasons.push(reason);
        else setPicks((p) => p.filter((x) => x.key !== pick.key));
      }
      if (clip && consent) {
        setProgress(t("Adding the recording…", "Добавляем запись…"));
        const data = new FormData();
        data.set("voice", clip);
        data.set("consent", "yes");
        const voiced = await addMemoryVoice(journey, id, data);
        if ("error" in voiced) reasons.push(voiced.error);
        else setClip(null);
      } else if (removeVoice && voice) await removeMemoryFile(journey, id, voice.id);
      if (reasons.length > 0) {
        const why = refusalText(reasons[0]);
        setError(
          t(
            `The memory is saved, but ${reasons.length} file${reasons.length === 1 ? "" : "s"} could not be added. ${why[0]} They are still here: try again, or remove them.`,
            `Воспоминание сохранено, но файлов не добавлено: ${reasons.length}. ${why[1]} Они остались здесь: попробуйте снова или уберите их.`
          )
        );
        return;
      }
      onDone();
    } catch {
      setError(t("That did not save. What is already saved is kept. Please try again.", "Не удалось сохранить. Уже сохранённое осталось. Попробуйте ещё раз."));
    } finally {
      setSaving(false);
      setProgress("");
    }
  }

  return (
    <form className="mem-form" onSubmit={save}>
      <h2>{entry ? t("Edit memory", "Изменить воспоминание") : t("Keep a moment", "Сохранить момент")}</h2>
      <div className="mem-form-top">
        <label className="mem-field grow">
          {t("Title", "Название")}
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required />
        </label>
        <div className="mem-field">
          <span>{t("When was this?", "Когда это было?")}</span>
          <DatePicker label={t("When was this?", "Когда это было?")} mode={mode} today={today} max={today} value={day} onChange={(v) => setDay(v || today)} />
        </div>
      </div>
      <label className="mem-field">
        {t("Note", "Заметка")}
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={4} />
      </label>

      <div className="mem-field">
        <span className="field-label">{t("Photos and videos", "Фото и видео")}</span>
        <div className="mem-picks">
          {existing.map((f) => (
            <div className="mem-pick" key={f.id}>
              {f.kind === "video" ? (
                <>
                  <video src={fileUrl(journey, entry!.id, f.id) + "#t=0.001"} preload="metadata" muted playsInline aria-hidden="true" tabIndex={-1} />
                  <span className="mem-play small" aria-hidden="true"><Icon name="videoplay" size={16} /></span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fileUrl(journey, entry!.id, f.id)} alt="" />
              )}
              <button type="button" className="mem-pick-x" aria-label={f.kind === "video" ? t("Remove video", "Убрать видео") : t("Remove photo", "Убрать фото")} onClick={() => setRemoved((r) => [...r, f.id])}>
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          {picks.map((p) => (
            <div className="mem-pick" key={p.key}>
              {p.video ? (
                <>
                  <video src={p.url + "#t=0.001"} preload="metadata" muted playsInline aria-hidden="true" tabIndex={-1} />
                  <span className="mem-play small" aria-hidden="true"><Icon name="videoplay" size={16} /></span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.url} alt="" />
              )}
              <button type="button" className="mem-pick-x" aria-label={p.video ? t("Remove video", "Убрать видео") : t("Remove photo", "Убрать фото")} onClick={() => setPicks((list) => list.filter((x) => x.key !== p.key))}>
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          {room > 0 && (
            <label className="mem-pick add">
              <input
                type="file"
                multiple
                accept="image/*,video/mp4,video/quicktime,video/webm"
                onChange={(e) => {
                  choose(e.target.files);
                  e.target.value = "";
                }}
              />
              <Icon name="camera" size={22} />
              <span>{t("Add photos or videos", "Добавить фото или видео")}</span>
            </label>
          )}
        </div>
      </div>

      <div className="mem-field">
        <span className="field-label">{t("Voice note", "Голосовая заметка")}</span>
        {voice && !removeVoice && !clip && (
          <div className="mem-voice">
            <audio controls preload="none" aria-label={t("Recording", "Запись")} src={fileUrl(journey, entry!.id, voice.id)} />
            <button type="button" className="ghost compact" onClick={() => setRemoveVoice(true)}>
              <Icon name="trash" size={16} /> {t("Remove recording", "Удалить запись")}
            </button>
          </div>
        )}
        {(!voice || removeVoice || clip) && (
          <>
            <Recorder t={t} disabled={saving} onClip={setClip} />
            {clip && (
              <label className="check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{" "}
                {t("I choose to keep this recording with the memory", "Я хочу сохранить эту запись вместе с воспоминанием")}
              </label>
            )}
          </>
        )}
      </div>

      {!entry && (
        <div className="mem-share">
          <span>
            <b>{share ? t("Shared with " + partnerName, "Видно: " + partnerName) : t("Only you can see this", "Видно только вам")}</b>
            <small>{t("You can change this any time.", "Это можно изменить в любой момент.")}</small>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={share}
            aria-label={t("Share with my partner", "Поделиться с партнёром")}
            className={"switch" + (share ? " on" : "")}
            onClick={() => setShare((s) => !s)}
          >
            <i />
          </button>
        </div>
      )}

      <div className="row">
        <button className="primary" disabled={saving || !title.trim() || (!!clip && !consent)} aria-busy={saving}>
          {entry ? t("Save changes", "Сохранить изменения") : t("Save memory", "Сохранить воспоминание")}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>
          {t("Cancel", "Отмена")}
        </button>
      </div>
      <p role="status" className="mem-progress">{progress}</p>
      {error && <p role="alert" className="feedback try">{error}</p>}
    </form>
  );
}
