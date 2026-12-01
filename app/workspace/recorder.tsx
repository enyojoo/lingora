"use client";
import { useEffect, useRef, useState } from "react";
import type { Translate } from "../../lib/demo";
import { voiceLimit } from "../../lib/study";
export function Recorder({
  t,
  onClip,
  disabled,
}: {
  t: Translate;
  onClip: (file: File | null) => void;
  disabled: boolean;
}) {
  const recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    alive = useRef(true),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [state, set] = useState<"idle" | "waiting" | "recording" | "stopping">(
      "idle"
    ),
    [preview, show] = useState(""),
    [error, report] = useState("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );
  async function start() {
    report("");
    onClip(null);
    show("");
    set("waiting");
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      )
        throw Error("unsupported");
      const type = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((x) => MediaRecorder.isTypeSupported(x));
      if (!type) throw Error("unsupported");
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const recording = new MediaRecorder(media, {
        mimeType: type,
        audioBitsPerSecond: 64000,
      });
      recorder.current = recording;
      const chunks: Blob[] = [];
      let size = 0,
        failed = false;
      recording.ondataavailable = (e) => {
        size += e.data.size;
        if (size <= voiceLimit) chunks.push(e.data);
        else if (recording.state === "recording") recording.stop();
      };
      recording.onerror = () => {
        failed = true;
        media.getTracks().forEach((track) => track.stop());
        if (recording.state === "recording") recording.stop();
      };
      recording.onstop = () => {
        if (timer.current) clearTimeout(timer.current);
        media.getTracks().forEach((track) => track.stop());
        if (!alive.current) return;
        set("idle");
        if (failed || !size || size > voiceLimit) {
          report(
            t(
              "Recording unavailable. Try again or answer in writing.",
              "Запись недоступна. Попробуй ещё раз или ответь письменно."
            )
          );
          return;
        }
        const clip = new File(chunks, "voice", { type: type.split(";")[0] });
        show(URL.createObjectURL(clip));
        onClip(clip);
      };
      recording.start(250);
      set("recording");
      timer.current = setTimeout(() => {
        if (recording.state === "recording") recording.stop();
      }, 90000);
    } catch {
      stream.current?.getTracks().forEach((track) => track.stop());
      if (alive.current) {
        set("idle");
        report(
          t(
            "Microphone unavailable. You can submit a written answer.",
            "Микрофон недоступен. Можно отправить письменный ответ."
          )
        );
      }
    }
  }
  return (
    <fieldset disabled={disabled}>
      <legend>
        {t("Optional voice answer", "Голосовой ответ по желанию")}
      </legend>
      <p>
        {t(
          "Record up to 90 seconds. Listen before sharing.",
          "Можно записать до 90 секунд. Прослушай запись перед отправкой."
        )}
      </p>
      {state === "recording" ? (
        <button
          type="button"
          onClick={() => {
            set("stopping");
            recorder.current?.stop();
          }}
        >
          {t("Stop recording", "Остановить запись")}
        </button>
      ) : (
        <button type="button" disabled={state !== "idle"} onClick={start}>
          {t("Record voice", "Записать голос")}
        </button>
      )}
      {preview && (
        <>
          <audio
            aria-label={t("Private preview", "Личное прослушивание")}
            src={preview}
            controls
          />
          <button
            type="button"
            onClick={() => {
              show("");
              onClip(null);
            }}
          >
            {t("Discard recording", "Удалить запись")}
          </button>
        </>
      )}
      <p role="status">
        {error ||
          (state === "recording"
            ? t("Recording…", "Идёт запись…")
            : state === "waiting"
            ? t("Waiting for microphone…", "Ожидание микрофона…")
            : "")}
      </p>
    </fieldset>
  );
}
