"use client";
import { useEffect } from "react";
export function Appearance({ mode, theme }: { mode: string; theme: string }) {
  useEffect(() => {
    document.documentElement.lang = mode === "en" ? "en" : "ru";
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
      document.documentElement.lang = "ru";
    };
  }, [mode, theme]);
  return null;
}
