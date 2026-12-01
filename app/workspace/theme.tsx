"use client";
import { useEffect } from "react";
export function Appearance({ mode, theme, role }: { mode: string; theme: string; role?: string }) {
  useEffect(() => {
    document.documentElement.lang = mode === "en" ? "en" : "ru";
    document.documentElement.dataset.uiMode = mode;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.role = role ?? "none";
    return () => {
      delete document.documentElement.dataset.theme;
      delete document.documentElement.dataset.uiMode;
      delete document.documentElement.dataset.role;
      document.documentElement.lang = "ru";
    };
  }, [mode, theme, role]);
  return null;
}
