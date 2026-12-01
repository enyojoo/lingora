"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Mode } from "../lib/demo";
import { setVisitorUiMode } from "./ui-mode";

const options: { id: Mode; label: string }[] = [
  { id: "ru", label: "RU" },
  { id: "en", label: "EN" },
  { id: "both", label: "RU / EN" },
];

export function LanguagePicker({
  current,
  placement = "inline",
}: {
  current: Mode;
  placement?: "inline" | "header";
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const currentLabel =
    options.find((opt) => opt.id === current)?.label ?? current;

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const pick = async (mode: Mode) => {
    if (pending || mode === current) {
      close();
      return;
    }
    setPending(true);
    close();
    try {
      await setVisitorUiMode(mode);
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={
        placement === "header"
          ? "lang-menu lang-menu-header"
          : "lang-menu"
      }
    >
      <button
        type="button"
        className="lang-menu-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Interface language"
        disabled={pending}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="lang-menu-value">{currentLabel}</span>
        <span className="lang-menu-chevron" aria-hidden="true" />
      </button>
      {open && (
        <ul className="lang-menu-panel" role="listbox" aria-label="Interface language">
          {options.map((opt) => (
            <li key={opt.id} role="presentation">
              <button
                type="button"
                role="option"
                className="lang-menu-option"
                aria-selected={opt.id === current}
                onClick={() => void pick(opt.id)}
              >
                {opt.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}