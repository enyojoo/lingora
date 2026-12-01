"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../icons";
import { translator, type Mode } from "../../lib/demo";
import { galleryLayout, type MemoryFile } from "../../lib/memories";

const noop = () => () => {};

export const fileUrl = (journey: string, memory: string, file: string) =>
  "/workspace/" + journey + "/memories/" + memory + "/media" + (file === "legacy" ? "" : "/" + file);

/** A memory's photos on its card, and a full-screen viewer to flick through them. */
export function MemoryGallery({
  journey,
  memory,
  photos,
  title,
  mode,
}: {
  journey: string;
  memory: string;
  photos: MemoryFile[];
  title: string;
  mode: Mode;
}) {
  const t = translator(mode);
  const [viewing, setViewing] = useState<number | null>(null);
  const { layout, shown, more } = galleryLayout(photos.length);
  if (layout === "none") return null;
  return (
    <>
      <div className={"mem-gallery " + layout}>
        {photos.slice(0, shown).map((photo, i) => (
          <a
            key={photo.id}
            href={fileUrl(journey, memory, photo.id)}
            className="mem-photo"
            aria-label={(photo.kind === "video" ? t("Open video", "Открыть видео") : t("Open photo", "Открыть фото")) + " " + (i + 1) + "/" + photos.length}
            style={layout === "one" && photo.width && photo.height ? { aspectRatio: `${photo.width} / ${photo.height}` } : undefined}
            onClick={(e) => {
              e.preventDefault();
              setViewing(i);
            }}
          >
            {photo.kind === "video" ? (
              <>
                {/* The first frame is the picture; the play badge says it is a video. */}
                <video src={fileUrl(journey, memory, photo.id) + "#t=0.001"} preload="metadata" muted playsInline tabIndex={-1} aria-hidden="true" />
                <span className="mem-play" aria-hidden="true">
                  <Icon name="videoplay" size={22} />
                </span>
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fileUrl(journey, memory, photo.id)} alt="" loading="lazy" decoding="async" />
            )}
            {more > 0 && i === shown - 1 && <span className="mem-more">+{more}</span>}
          </a>
        ))}
      </div>
      {viewing !== null && (
        <Viewer journey={journey} memory={memory} photos={photos} start={viewing} title={title} mode={mode} onClose={() => setViewing(null)} />
      )}
    </>
  );
}

function Viewer({
  journey,
  memory,
  photos,
  start,
  title,
  mode,
  onClose,
}: {
  journey: string;
  memory: string;
  photos: MemoryFile[];
  start: number;
  title: string;
  mode: Mode;
  onClose: () => void;
}) {
  const t = translator(mode);
  const client = useSyncExternalStore(noop, () => true, () => false);
  const [index, setIndex] = useState(start);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touch = useRef<number | null>(null);
  const go = useCallback((step: number) => setIndex((i) => (i + step + photos.length) % photos.length), [photos.length]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = previous;
      opener?.focus?.();
    };
  }, [go, onClose]);

  if (!client) return null;
  const photo = photos[index];
  return createPortal(
    <div
      className="mem-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const delta = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(delta) > 50) go(delta < 0 ? 1 : -1);
      }}
    >
      <div className="mem-viewer-bar">
        <span>
          {index + 1} / {photos.length}
        </span>
        <button ref={closeRef} type="button" className="mem-viewer-btn" onClick={onClose} aria-label={t("Close", "Закрыть")}>
          <Icon name="close" size={22} />
        </button>
      </div>
      {photo.kind === "video" ? (
        <video key={photo.id} className="mem-viewer-img" src={fileUrl(journey, memory, photo.id)} controls autoPlay playsInline aria-label={title + " " + (index + 1)} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="mem-viewer-img" src={fileUrl(journey, memory, photo.id)} alt={title + " " + (index + 1)} />
      )}
      {photos.length > 1 && (
        <>
          <button type="button" className="mem-viewer-btn prev" onClick={() => go(-1)} aria-label={t("Previous", "Предыдущее")}>
            <Icon name="back" size={24} />
          </button>
          <button type="button" className="mem-viewer-btn next" onClick={() => go(1)} aria-label={t("Next", "Следующее")}>
            <Icon name="next" size={24} />
          </button>
        </>
      )}
    </div>,
    document.body
  );
}
