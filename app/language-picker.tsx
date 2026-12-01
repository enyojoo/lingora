"use client";
import type { Mode } from "../lib/demo";
import { setVisitorUiMode } from "./ui-mode";

export function LanguagePicker({ current }: { current: Mode }) {
  const options: { id: Mode; label: string }[] = [
    { id: "ru", label: "RU" },
    { id: "en", label: "EN" },
    { id: "both", label: "RU / EN" },
  ];
  return (
    <p className="lang-picker" role="navigation" aria-label="Interface language">
      {options.map((opt, i) => (
        <span key={opt.id}>
          {i > 0 && " · "}
          <button
            type="button"
            className={opt.id === current ? "active" : undefined}
            aria-current={opt.id === current ? "true" : undefined}
            onClick={() => void setVisitorUiMode(opt.id)}
          >
            {opt.label}
          </button>
        </span>
      ))}
    </p>
  );
}